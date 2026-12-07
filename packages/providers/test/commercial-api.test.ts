import { describe, expect, it } from 'vitest';
import {
  CELL_SIZE_M,
  cellFromId,
  cellOf,
  cellsCovering,
  ensureAreaCached,
  inCell,
  normalizeApiItem,
  parseRadiusResponse,
  RADIUS_MAX_M,
  type RpcClient,
  radiusUrl,
  stdrYmToDate,
} from '../src/index.ts';
import { apiItem, apiPage, GATEWAY_KEY_JSON, GATEWAY_LIMIT_XML, NO_DATA_JSON } from './fixtures/sbiz-api.ts';

const KEY = 'dummy+key/=='; // 가짜 키. 인코딩 확인용

describe('요청 URL', () => {
  it('키는 serviceKey 쿼리로 한 번만 인코딩하고, 반경은 2,000m 이하만', () => {
    const u = radiusUrl({ lat: 35.5, lng: 129.3, radiusM: 1800, largeClass: 'I2', pageNo: 2 }, KEY);
    expect(u).toContain(
      '/storeListInRadius?radius=1800&cx=129.3000000&cy=35.5000000&indsLclsCd=I2&numOfRows=1000&pageNo=2&type=json',
    );
    expect(u.endsWith(`serviceKey=${encodeURIComponent(KEY)}`)).toBe(true);
    expect(() => radiusUrl({ lat: 35.5, lng: 129.3, radiusM: 2001, largeClass: 'I2', pageNo: 1 }, KEY)).toThrow();
  });
});

describe('응답 해석', () => {
  it('header/body 형태(실측)', () => {
    const r = parseRadiusResponse(apiPage([apiItem()], 1));
    expect(r).toMatchObject({ resultCode: '00', totalCount: 1, stdrYm: '202609' });
    expect('items' in r && r.items).toHaveLength(1);
  });

  it('response로 한 번 더 감싼 형태, items.item 배열·단일 객체', () => {
    const wrap = (items: unknown) =>
      JSON.stringify({
        response: { header: { resultCode: '00', stdrYm: '202609' }, body: { items, totalCount: '2' } },
      });
    expect(parseRadiusResponse(wrap({ item: [apiItem(), apiItem()] }))).toMatchObject({ totalCount: 2 });
    const single = parseRadiusResponse(wrap({ item: apiItem() }));
    expect('items' in single && single.items).toHaveLength(1);
  });

  it('평면 형태(Swagger처럼 header 없이)', () => {
    const flat = JSON.stringify({ resultCode: '00', totalCount: '0', items: [] });
    expect(parseRadiusResponse(flat)).toMatchObject({ totalCount: 0, items: [] });
  });

  it('데이터 없음(03), 게이트웨이 오류(XML), 제공처 오류, 깨진 응답', () => {
    expect(parseRadiusResponse(JSON.stringify({ header: { resultCode: '03', resultMsg: 'NODATA_ERROR' } }))).toEqual({
      kind: 'NO_DATA',
    });
    expect(parseRadiusResponse(GATEWAY_LIMIT_XML)).toEqual({
      kind: 'GATEWAY',
      code: '22',
      message: 'LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR',
    });
    expect(parseRadiusResponse(JSON.stringify({ header: { resultCode: '10', resultMsg: 'INVALID' } }))).toMatchObject({
      kind: 'PROVIDER',
      code: '10',
    });
    expect(parseRadiusResponse('{')).toMatchObject({ kind: 'MALFORMED' });
  });

  it('데이터 없음(실측 형태: body 빈 객체, stdrYm 없음)', () => {
    expect(parseRadiusResponse(NO_DATA_JSON)).toEqual({ kind: 'NO_DATA' });
  });

  it('게이트웨이 오류(JSON, 실측 형태)', () => {
    expect(parseRadiusResponse(GATEWAY_KEY_JSON)).toEqual({
      kind: 'GATEWAY',
      code: '30',
      message: '등록되지 않은 서비스키',
    });
    expect(parseRadiusResponse(JSON.stringify({ header: { resultCode: '00' }, body: { items: 'x' } }))).toMatchObject({
      kind: 'MALFORMED',
    });
  });

  it('API 항목을 파일과 같은 규칙으로 정규화(허용 목록·좌표·시도)', () => {
    expect(normalizeApiItem(apiItem(), 0, new Set())).toMatchObject({
      externalId: 'MA0000000000000101',
      category: 'CAFE',
      floor: '2',
      regionCode: '31',
      latitude: 35.5384,
    });
    expect(normalizeApiItem(apiItem({ indsSclsCd: 'I20701' }), 0, new Set())).toBe('SKIPPED');
    expect(normalizeApiItem(apiItem({ lat: '', lon: '' }), 0, new Set())).toMatchObject({ reason: 'COORD_MISSING' });
    expect(normalizeApiItem(apiItem({ lat: null, lon: null }), 0, new Set())).toMatchObject({
      reason: 'COORD_MISSING',
    });
    // 실측은 숫자, 문서(Swagger)는 문자열. 둘 다 같은 결과
    expect(normalizeApiItem(apiItem({ lat: '35.5384', lon: '129.3114' }), 0, new Set())).toMatchObject({
      latitude: 35.5384,
      longitude: 129.3114,
    });
  });

  it('기준년월 → 그 달 말일', () => {
    expect(stdrYmToDate('202609')).toBe('2026-09-30');
    expect(stdrYmToDate('202602')).toBe('2026-02-28');
    expect(stdrYmToDate('202613')).toBeNull();
    expect(stdrYmToDate(null)).toBeNull();
  });
});

describe('격자', () => {
  it('셀 ID로 같은 셀을 되찾고, 점은 자기 셀 안에 있다', () => {
    const c = cellOf(35.5384, 129.3114);
    expect(cellFromId(c.id)).toEqual(c);
    expect(inCell(c, 35.5384, 129.3114)).toBe(true);
    expect(cellFromId('bad')).toBeNull();
  });

  it('조회 반경은 2,000m 이하이고 셀 네 모서리를 덮는다(제주~강원 위도)', () => {
    for (const lat of [33.2, 35.5, 38.5]) {
      const c = cellOf(lat, 127);
      expect(c.fetchRadiusM).toBeLessThanOrEqual(RADIUS_MAX_M);
      for (const [y, x] of [
        [c.minLat, c.minLng],
        [c.minLat, c.maxLng],
        [c.maxLat, c.minLng],
        [c.maxLat, c.maxLng],
      ] as const) {
        const dy = (y - c.centerLat) * 111_320;
        const dx = (x - c.centerLng) * 111_320 * Math.cos((y * Math.PI) / 180);
        expect(Math.hypot(dx, dy)).toBeLessThan(c.fetchRadiusM);
      }
    }
  });

  it('반경 안 점은 모두 덮는 셀 중 하나에 있다', () => {
    const lat = 37.5663;
    const lng = 126.9779;
    const cells = cellsCovering(lat, lng, 3000);
    expect(cells.length).toBeGreaterThanOrEqual(4);
    expect(cells.length).toBeLessThanOrEqual(16);
    for (let a = 0; a < 360; a += 15) {
      for (const r of [0, 1000, 2999]) {
        const p = {
          lat: lat + (r * Math.sin((a * Math.PI) / 180)) / 111_320,
          lng: lng + (r * Math.cos((a * Math.PI) / 180)) / (111_320 * Math.cos((lat * Math.PI) / 180)),
        };
        expect(cells.some((c) => inCell(c, p.lat, p.lng))).toBe(true);
      }
    }
    expect(CELL_SIZE_M).toBe(2500);
  });
});

/** 캐시 RPC를 흉내 내는 메모리 DB(오케스트레이터 단위 테스트용. 실제 RPC는 packages/db 통합 테스트) */
function fakeDb(opts: { budget?: number; fresh?: string[] } = {}) {
  const stored = new Map<string, { count: number; dataAsOf: string | null }>();
  const failed = new Map<string, string>();
  let budget = opts.budget ?? 1000;
  const calls: string[] = [];
  const db: RpcClient = {
    async rpc(fn, args) {
      calls.push(fn);
      if (fn === 'place_cache_claim') {
        const ids = args.p_cell_ids as string[];
        const toFetch = args.p_fetch_enabled ? ids.filter((x) => !opts.fresh?.includes(x)) : [];
        const limited = args.p_fetch_enabled ? [] : ids.filter((x) => !opts.fresh?.includes(x));
        return { data: { toFetch, busy: [], limited, cooling: [] }, error: null };
      }
      if (fn === 'api_budget_take') {
        if (budget <= 0) return { data: false, error: null };
        budget--;
        return { data: true, error: null };
      }
      if (fn === 'place_cache_store') {
        stored.set(args.p_cell_id as string, {
          count: (args.p_places as unknown[]).length,
          dataAsOf: args.p_data_as_of as string | null,
        });
        return { data: null, error: null };
      }
      if (fn === 'place_cache_fail') {
        failed.set(args.p_cell_id as string, args.p_error_code as string);
        return { data: null, error: null };
      }
      return { data: 0, error: null };
    },
  };
  return { db, stored, failed, calls };
}

const ULSAN = { lat: 35.5384, lng: 129.3114, userId: '00000000-0000-0000-0000-000000000001' };

describe('온디맨드 캐시 채우기(가짜 DB·가짜 API)', () => {
  it('셀마다 대분류 2개를 받아 셀 안 허용 업종만 저장한다', async () => {
    const { db, stored } = fakeDb();
    const home = cellOf(ULSAN.lat, ULSAN.lng);
    const urls: string[] = [];
    const fetchText = async (url: string) => {
      urls.push(url);
      const isFood = url.includes('indsLclsCd=I2');
      return {
        status: 200,
        text: apiPage(
          isFood
            ? [apiItem(), apiItem({ bizesId: 'MA0000000000000102', indsSclsCd: 'I20701' })]
            : [apiItem({ bizesId: 'MA0000000000000103', indsSclsCd: 'R10407', indsSclsNm: '노래방' })],
        ),
      };
    };
    const r = await ensureAreaCached({ ...ULSAN, radiusM: 300 }, { db, fetchText, serviceKey: KEY });
    expect(r).toMatchObject({ status: 'COMPLETE', reasons: [] });
    expect(r.apiCalls).toBe(r.cells * 2);
    // 같은 좌표 업소는 그 좌표가 든 셀에만 저장된다
    expect(stored.get(home.id)).toEqual({ count: 2, dataAsOf: '2026-09-30' });
    for (const [id, v] of stored) if (id !== home.id) expect(v.count).toBe(0);
    expect(urls.every((u) => u.includes('serviceKey='))).toBe(true);
  });

  it('페이지가 여러 개면 끝까지 받는다(상한 안에서)', async () => {
    const { db } = fakeDb();
    const seenPages: string[] = [];
    const fetchText = async (url: string) => {
      seenPages.push(/pageNo=(\d+)/.exec(url)?.[1] ?? '');
      return { status: 200, text: apiPage([], 2500) };
    };
    const r = await ensureAreaCached({ ...ULSAN, radiusM: 100 }, { db, fetchText, serviceKey: KEY });
    expect(r.apiCalls).toBe(r.cells * 2 * 3);
    expect(seenPages.slice(0, 3)).toEqual(['1', '2', '3']);
  });

  it('하루 호출 상한에 닿으면 멈추고 PARTIAL(DAILY_LIMIT), 셀은 실패로 남긴다', async () => {
    const { db, failed } = fakeDb({ budget: 1 });
    const fetchText = async () => ({ status: 200, text: apiPage([apiItem()]) });
    const r = await ensureAreaCached({ ...ULSAN, radiusM: 100 }, { db, fetchText, serviceKey: KEY });
    expect(r).toMatchObject({ status: 'PARTIAL', reasons: ['DAILY_LIMIT'], fetchedCells: 0 });
    expect([...failed.values()]).toContain('DAILY_LIMIT');
  });

  it('게이트웨이 오류는 PROVIDER_ERROR, 오류 코드에 키·URL이 없다', async () => {
    const { db, failed } = fakeDb();
    const logs: string[] = [];
    const fetchText = async () => ({ status: 200, text: GATEWAY_LIMIT_XML });
    const r = await ensureAreaCached(
      { ...ULSAN, radiusM: 100 },
      { db, fetchText, serviceKey: KEY, log: (m) => logs.push(m) },
    );
    expect(r).toMatchObject({ status: 'PARTIAL', reasons: ['PROVIDER_ERROR'] });
    expect([...failed.values()][0]).toBe('GATEWAY_22');
    expect(logs.join('\n')).not.toContain(KEY);
    expect(logs.join('\n')).not.toContain('serviceKey');
  });

  it('미등록 키(HTTP 403 + JSON)는 GATEWAY_30', async () => {
    const { db, failed } = fakeDb();
    const fetchText = async () => ({ status: 403, text: GATEWAY_KEY_JSON });
    const r = await ensureAreaCached({ ...ULSAN, radiusM: 100 }, { db, fetchText, serviceKey: KEY });
    expect(r).toMatchObject({ status: 'PARTIAL', reasons: ['PROVIDER_ERROR'] });
    expect([...failed.values()][0]).toBe('GATEWAY_30');
  });

  it('키가 없으면 API를 부르지 않고 캐시만(PROVIDER_NOT_CONFIGURED)', async () => {
    const { db } = fakeDb();
    let called = 0;
    const r = await ensureAreaCached(
      { ...ULSAN, radiusM: 100 },
      {
        db,
        serviceKey: null,
        fetchText: async () => {
          called++;
          return { status: 200, text: '' };
        },
      },
    );
    expect(called).toBe(0);
    expect(r).toMatchObject({ status: 'PARTIAL', reasons: ['PROVIDER_NOT_CONFIGURED'], apiCalls: 0 });
  });

  it('신선한 셀만이면 API를 부르지 않는다', async () => {
    const ids = cellsCovering(ULSAN.lat, ULSAN.lng, 100).map((c) => c.id);
    const { db } = fakeDb({ fresh: ids });
    const r = await ensureAreaCached(
      { ...ULSAN, radiusM: 100 },
      { db, serviceKey: KEY, fetchText: async () => ({ status: 500, text: '' }) },
    );
    expect(r).toMatchObject({ status: 'COMPLETE', apiCalls: 0, fetchedCells: 0 });
  });

  it('반경이 상한보다 크면 상한까지만 채우고 RADIUS_TOO_LARGE', async () => {
    const { db } = fakeDb();
    const r = await ensureAreaCached(
      { ...ULSAN, radiusM: 10_000 },
      { db, serviceKey: KEY, fetchText: async () => ({ status: 200, text: apiPage([]) }) },
    );
    expect(r.reasons).toEqual(['RADIUS_TOO_LARGE']);
    expect(r.cells).toBe(cellsCovering(ULSAN.lat, ULSAN.lng, 3000).length);
  });
});
