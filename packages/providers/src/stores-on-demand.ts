// 상시 장소 온디맨드 캐시(ADR-027): 검색 지역을 덮는 격자 셀 중 캐시에 없거나 오래된 셀만 상가 API로 받아 DB에 넣는다.
// 프레임워크·런타임 독립. HTTP 호출과 DB RPC는 주입받는다(Edge Function은 Deno fetch + supabase-js, 테스트는 가짜).
// 인증키가 든 URL은 로그·오류·반환값에 넣지 않는다.
import {
  type Cell,
  cellFromId,
  cellsCovering,
  FETCH_LARGE_CLASSES,
  inCell,
  normalizeApiItem,
  PAGE_MAX,
  parseRadiusResponse,
  radiusUrl,
  stdrYmToDate,
} from './commercial-api.ts';
import { isRejectedStore, type NormalizedStore } from './commercial-stores.ts';

/** 최소 RPC 인터페이스(supabase-js 클라이언트가 만족한다) */
export interface RpcClient {
  rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export type CoverageReason =
  | 'DAILY_LIMIT'
  | 'USER_LIMIT'
  | 'PROVIDER_ERROR'
  | 'PROVIDER_NOT_CONFIGURED'
  | 'RADIUS_TOO_LARGE'
  | 'IN_PROGRESS';

export interface CoverageResult {
  /** COMPLETE: 검색 지역을 덮는 셀이 모두 캐시에 있다 */
  status: 'COMPLETE' | 'PARTIAL';
  reasons: CoverageReason[];
  cells: number;
  fetchedCells: number;
  apiCalls: number;
}

export interface OnDemandConfig {
  /** 이 반경까지만 API로 채운다. 더 크면 캐시만 검색한다 */
  maxFetchRadiusM: number;
  /** 셀 신선도(일). 원천 갱신이 분기라 30일이면 충분하다 */
  ttlDays: number;
  leaseSec: number;
  /** 출처 전체 하루 API 호출 상한(개발계정 일 10,000건보다 낮게) */
  dailyCallCap: number;
  /** 사용자 1명이 1시간에 새로 받을 수 있는 셀 수 */
  userHourlyCellCap: number;
  /** 캐시 장소 상한(무료 DB 500MB 안에 두려고) */
  maxCachedPlaces: number;
  /** 대분류 한 개당 최대 페이지(밀집 지역 보호) */
  maxPagesPerClass: number;
  /** 동시에 받는 셀 수(제공처 30 tps) */
  concurrency: number;
}

export const DEFAULT_ON_DEMAND: OnDemandConfig = {
  maxFetchRadiusM: 3000,
  ttlDays: 30,
  leaseSec: 120,
  dailyCallCap: 8000,
  userHourlyCellCap: 30,
  maxCachedPlaces: 300_000,
  maxPagesPerClass: 20,
  concurrency: 3,
};

export interface OnDemandDeps {
  /** service_role 클라이언트(캐시 RPC 전용) */
  db: RpcClient;
  /** URL → { status, text }. 타임아웃은 호출 측 책임 */
  fetchText: (url: string) => Promise<{ status: number; text: string }>;
  /** 없으면 캐시만 쓴다(PROVIDER_NOT_CONFIGURED) */
  serviceKey: string | null;
  baseUrl?: string;
  config?: Partial<OnDemandConfig>;
  /** 운영 로그(키·URL 없이 셀 ID·코드만) */
  log?: (msg: string) => void;
}

// 매개변수 프로퍼티는 Node 타입 제거(strip-only) 모드에서 못 쓴다. 필드를 따로 둔다
class CellFetchError extends Error {
  readonly code: string;
  readonly apiCalls: number;
  constructor(code: string, apiCalls: number) {
    super(code);
    this.code = code;
    this.apiCalls = apiCalls;
  }
}

async function call<T>(db: RpcClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const r = await db.rpc(fn, args);
  if (r.error) throw new Error(`${fn}: ${r.error.message}`);
  return r.data as T;
}

/** 셀 하나: 대분류별로 페이지를 끝까지 받아 셀 안 허용 업종만 모은다 */
async function fetchCell(
  cell: Cell,
  deps: OnDemandDeps,
  cfg: OnDemandConfig,
): Promise<{ stores: NormalizedStore[]; dataAsOf: string | null; apiCalls: number }> {
  const seen = new Set<string>();
  const stores: NormalizedStore[] = [];
  let apiCalls = 0;
  let stdrYm: string | null = null;
  for (const largeClass of FETCH_LARGE_CLASSES) {
    let pages = 1;
    for (let pageNo = 1; pageNo <= pages; pageNo++) {
      const granted = await call<boolean>(deps.db, 'api_budget_take', {
        p_source_code: 'sbiz-api',
        p_calls: 1,
        p_daily_cap: cfg.dailyCallCap,
      });
      if (!granted) throw new CellFetchError('DAILY_LIMIT', apiCalls);
      apiCalls++;
      let res: { status: number; text: string };
      try {
        res = await deps.fetchText(
          radiusUrl(
            { lat: cell.centerLat, lng: cell.centerLng, radiusM: cell.fetchRadiusM, largeClass, pageNo },
            deps.serviceKey as string,
            deps.baseUrl,
          ),
        );
      } catch {
        throw new CellFetchError('NETWORK', apiCalls);
      }
      if (res.status >= 500) throw new CellFetchError(`HTTP_${res.status}`, apiCalls);
      const page = parseRadiusResponse(res.text);
      if ('kind' in page) {
        if (page.kind === 'NO_DATA') break;
        const code = page.kind === 'MALFORMED' ? 'MALFORMED' : `${page.kind}_${page.code || 'UNKNOWN'}`;
        throw new CellFetchError(code, apiCalls);
      }
      stdrYm = stdrYm ?? page.stdrYm;
      pages = Math.min(Math.ceil(page.totalCount / PAGE_MAX), cfg.maxPagesPerClass);
      if (Math.ceil(page.totalCount / PAGE_MAX) > cfg.maxPagesPerClass) {
        deps.log?.(`[places] ${cell.id} ${largeClass} 페이지 상한 도달(${page.totalCount}건)`);
      }
      page.items.forEach((item, i) => {
        const x = normalizeApiItem(item, i, seen);
        if (x === 'SKIPPED' || isRejectedStore(x)) return;
        // 반경 원이 이웃 셀까지 덮는다. 셀 안 업소만 이 셀에 저장해 셀끼리 겹치지 않게 한다
        if (inCell(cell, x.latitude, x.longitude)) stores.push(x);
      });
    }
  }
  return { stores, dataAsOf: stdrYmToDate(stdrYm), apiCalls };
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>): Promise<void> {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: Math.min(n, queue.length) }, async () => {
      for (let x = queue.shift(); x !== undefined; x = queue.shift()) await fn(x);
    }),
  );
}

/**
 * 검색 지역을 캐시에 채운다. 검색 자체는 호출 측이 search_places RPC로 한다.
 * 실패해도 throw하지 않고 PARTIAL과 이유를 돌려준다(캐시된 결과는 보여 줄 수 있다).
 */
export async function ensureAreaCached(
  area: { lat: number; lng: number; radiusM: number; userId: string },
  deps: OnDemandDeps,
): Promise<CoverageResult> {
  const cfg = { ...DEFAULT_ON_DEMAND, ...deps.config };
  const reasons = new Set<CoverageReason>();
  const fetchRadius = Math.min(area.radiusM, cfg.maxFetchRadiusM);
  if (area.radiusM > cfg.maxFetchRadiusM) reasons.add('RADIUS_TOO_LARGE');
  const cells = cellsCovering(area.lat, area.lng, fetchRadius);

  const claim = await call<{ toFetch: string[]; busy: string[]; limited: string[]; cooling: string[] }>(
    deps.db,
    'place_cache_claim',
    {
      p_user_id: area.userId,
      p_cell_ids: cells.map((c) => c.id),
      p_ttl_days: cfg.ttlDays,
      p_lease_sec: cfg.leaseSec,
      p_user_hourly_cap: cfg.userHourlyCellCap,
      p_fetch_enabled: Boolean(deps.serviceKey),
    },
  );
  if (claim.busy.length) reasons.add('IN_PROGRESS');
  // 최근 10분 안에 실패한 셀은 다시 부르지 않는다(제공처 장애 때 호출 폭주 방지)
  if (claim.cooling.length) reasons.add('PROVIDER_ERROR');
  if (claim.limited.length) reasons.add(deps.serviceKey ? 'USER_LIMIT' : 'PROVIDER_NOT_CONFIGURED');

  let fetchedCells = 0;
  let apiCalls = 0;
  await pool(claim.toFetch, cfg.concurrency, async (id) => {
    const cell = cellFromId(id);
    if (!cell) return;
    try {
      const r = await fetchCell(cell, deps, cfg);
      apiCalls += r.apiCalls;
      await call(deps.db, 'place_cache_store', {
        p_cell_id: id,
        p_places: r.stores,
        p_data_as_of: r.dataAsOf,
        p_api_calls: r.apiCalls,
      });
      fetchedCells++;
    } catch (e) {
      const code = e instanceof CellFetchError ? e.code : 'STORE_FAILED';
      apiCalls += e instanceof CellFetchError ? e.apiCalls : 0;
      reasons.add(code === 'DAILY_LIMIT' ? 'DAILY_LIMIT' : 'PROVIDER_ERROR');
      deps.log?.(`[places] ${id} 실패: ${code}`);
      await call(deps.db, 'place_cache_fail', {
        p_cell_id: id,
        p_error_code: code,
        p_api_calls: e instanceof CellFetchError ? e.apiCalls : 0,
      }).catch(() => undefined);
    }
  });

  if (fetchedCells > 0) {
    await call(deps.db, 'place_cache_evict', { p_max_places: cfg.maxCachedPlaces }).catch((e) =>
      deps.log?.(`[places] 캐시 정리 실패: ${e instanceof Error ? e.message : e}`),
    );
  }
  return {
    status: reasons.size === 0 ? 'COMPLETE' : 'PARTIAL',
    reasons: [...reasons],
    cells: cells.length,
    fetchedCells,
    apiCalls,
  };
}
