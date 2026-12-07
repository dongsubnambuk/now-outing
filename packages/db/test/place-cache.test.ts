// T06c 온디맨드 캐시: @now/providers ensureAreaCached + 실제 캐시 RPC(로컬 Supabase) + 가짜 상가 API(fetchText 주입).
// 가짜 API 응답은 [가상] 업소다. 실제 API 호출은 하지 않는다(키 없음).
import { placeSearchResponse } from '@now/contracts';
import { cellOf, cellsCovering, ensureAreaCached, type OnDemandDeps, type RpcClient } from '@now/providers';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import { apiItem, apiPage } from '../../providers/test/fixtures/sbiz-api.ts';
import { adminClient, expectRpcError, signInAnon } from './helpers.ts';

const admin = adminClient();
const service = admin as unknown as RpcClient;
const KEY = 'dummy-key';
const ULSAN = { lat: 35.5384, lng: 129.3114 };
const HOME = cellOf(ULSAN.lat, ULSAN.lng);

/** 홈 셀 안의 가짜 업소 n개(대분류 I2), 나머지 셀은 빈 응답 */
function fakeApi(opts: { n?: number; prefix?: string; status?: number } = {}) {
  const urls: string[] = [];
  const fetchText: OnDemandDeps['fetchText'] = async (url) => {
    urls.push(url);
    if (opts.status) return { status: opts.status, text: '' };
    const cy = Number(/cy=([\d.]+)/.exec(url)?.[1]);
    const cx = Number(/cx=([\d.]+)/.exec(url)?.[1]);
    const isHome = Math.abs(cy - HOME.centerLat) < 1e-6 && Math.abs(cx - HOME.centerLng) < 1e-6;
    if (!isHome || !url.includes('indsLclsCd=I2')) return { status: 200, text: apiPage([]) };
    const items = Array.from({ length: opts.n ?? 3 }, (_, i) =>
      apiItem({
        bizesId: `${opts.prefix ?? 'MA00'}${String(i).padStart(14, '0')}`,
        bizesNm: `[가상] 캐시 카페 ${i}`,
        lat: String(ULSAN.lat + i * 0.0001),
        lon: String(ULSAN.lng),
      }),
    );
    return { status: 200, text: apiPage(items) };
  };
  return { urls, fetchText };
}

async function user() {
  const s = await signInAnon();
  return { client: s.db as unknown as SupabaseClient, userId: s.userId };
}

async function search(client: SupabaseClient, radius = 300) {
  const r = await client.rpc('search_places', { p_lat: ULSAN.lat, p_lng: ULSAN.lng, p_radius_m: radius });
  if (r.error) throw new Error(r.error.message);
  return placeSearchResponse.parse(r.data);
}

beforeEach(async () => {
  for (const t of ['place_cache_cells', 'places', 'data_sync_runs'] as const) {
    const { error } = await admin
      .from(t)
      .delete()
      .not(t === 'place_cache_cells' ? 'cell_id' : 'id', 'is', null);
    if (error) throw new Error(error.message);
  }
  const u1 = await admin.from('provider_api_usage').delete().gte('calls', 0);
  const u2 = await admin.from('place_cache_user_usage').delete().gte('cells', 0);
  if (u1.error || u2.error) throw new Error((u1.error ?? u2.error)?.message);
});

describe('캐시 채우기', () => {
  it('처음 검색하면 API로 받아 캐시하고, 검색 RPC가 그 장소를 돌려준다', async () => {
    const { client, userId } = await user();
    const api = fakeApi();
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 300, userId },
      { db: service, serviceKey: KEY, fetchText: api.fetchText },
    );
    expect(cov).toMatchObject({ status: 'COMPLETE', reasons: [] });
    expect(cov.apiCalls).toBe(cov.cells * 2);
    const r = await search(client);
    expect(r.items.map((x) => x.name)).toEqual(['[가상] 캐시 카페 0', '[가상] 캐시 카페 1', '[가상] 캐시 카페 2']);
    expect(r.items[0]?.source).toMatchObject({ code: 'sbiz-api', dataAsOf: '2026-09-30' });
    expect(r.sources.find((x) => x.code === 'sbiz-api')?.lastSuccessAt).not.toBeNull();
    const cell = await admin
      .from('place_cache_cells')
      .select('status, item_count, api_calls')
      .eq('cell_id', HOME.id)
      .single();
    expect(cell.data).toEqual({ status: 'READY', item_count: 3, api_calls: 2 });
  });

  it('두 번째 검색은 API를 부르지 않는다(신선한 캐시)', async () => {
    const { userId } = await user();
    const api = fakeApi();
    await ensureAreaCached(
      { ...ULSAN, radiusM: 300, userId },
      { db: service, serviceKey: KEY, fetchText: api.fetchText },
    );
    const before = api.urls.length;
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 300, userId },
      { db: service, serviceKey: KEY, fetchText: api.fetchText },
    );
    expect(api.urls.length).toBe(before);
    expect(cov).toMatchObject({ status: 'COMPLETE', apiCalls: 0 });
  });

  it('오래된 셀은 다시 받고, 응답에서 빠진 업소는 지운다', async () => {
    const { client, userId } = await user();
    await ensureAreaCached(
      { ...ULSAN, radiusM: 300, userId },
      { db: service, serviceKey: KEY, fetchText: fakeApi({ n: 3 }).fetchText },
    );
    await admin.from('place_cache_cells').update({ fetched_at: '2026-01-01T00:00:00Z' }).neq('cell_id', '');
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 300, userId },
      { db: service, serviceKey: KEY, fetchText: fakeApi({ n: 2 }).fetchText },
    );
    expect(cov.fetchedCells).toBe(cov.cells);
    expect((await search(client)).items.map((x) => x.name)).toEqual(['[가상] 캐시 카페 0', '[가상] 캐시 카페 1']);
  });

  it('제공처 오류: 처음 받는 셀은 FAILED, 10분 안에는 다시 부르지 않는다', async () => {
    const { userId } = await user();
    const bad = fakeApi({ status: 503 });
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: KEY, fetchText: bad.fetchText },
    );
    expect(cov).toMatchObject({ status: 'PARTIAL', reasons: ['PROVIDER_ERROR'], fetchedCells: 0 });
    const cell = await admin.from('place_cache_cells').select('status, error_code').eq('cell_id', HOME.id).single();
    expect(cell.data).toEqual({ status: 'FAILED', error_code: 'HTTP_503' });
    const calls = bad.urls.length;
    const again = await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: KEY, fetchText: bad.fetchText },
    );
    expect(bad.urls.length).toBe(calls);
    expect(again.reasons).toEqual(['PROVIDER_ERROR']);
  });

  it('오래된 캐시를 다시 받다 실패하면 옛 캐시를 남긴다', async () => {
    const { client, userId } = await user();
    await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: KEY, fetchText: fakeApi().fetchText },
    );
    await admin.from('place_cache_cells').update({ fetched_at: '2026-01-01T00:00:00Z' }).neq('cell_id', '');
    await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: KEY, fetchText: fakeApi({ status: 500 }).fetchText },
    );
    const cell = await admin.from('place_cache_cells').select('status, error_code').eq('cell_id', HOME.id).single();
    expect(cell.data).toEqual({ status: 'READY', error_code: 'HTTP_500' });
    expect((await search(client)).items).toHaveLength(3);
  });

  it('하루 호출 상한: 예산을 넘으면 부르지 않는다', async () => {
    const { userId } = await user();
    const api = fakeApi();
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: KEY, fetchText: api.fetchText, config: { dailyCallCap: 1 } },
    );
    expect(cov.reasons).toContain('DAILY_LIMIT');
    expect(api.urls).toHaveLength(1);
    const usage = await admin.from('provider_api_usage').select('calls').single();
    expect(usage.data?.calls).toBe(1);
  });

  it('사용자 시간당 셀 상한', async () => {
    const { userId } = await user();
    const n = cellsCovering(ULSAN.lat, ULSAN.lng, 3000).length;
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 3000, userId },
      { db: service, serviceKey: KEY, fetchText: fakeApi().fetchText, config: { userHourlyCellCap: 2 } },
    );
    expect(cov).toMatchObject({ status: 'PARTIAL', fetchedCells: 2, reasons: ['USER_LIMIT'] });
    expect(n).toBeGreaterThan(2);
  });

  it('같은 셀을 두 요청이 동시에 받지 않는다(임대)', async () => {
    const a = await user();
    const b = await user();
    const ids = [HOME.id];
    const args = (u: string) => ({
      p_user_id: u,
      p_cell_ids: ids,
      p_ttl_days: 30,
      p_lease_sec: 60,
      p_user_hourly_cap: 10,
      p_fetch_enabled: true,
    });
    const [r1, r2] = await Promise.all([
      admin.rpc('place_cache_claim', args(a.userId)),
      admin.rpc('place_cache_claim', args(b.userId)),
    ]);
    const all = [r1.data, r2.data] as { toFetch: string[]; busy: string[] }[];
    expect(all.flatMap((x) => x.toFetch)).toEqual(ids);
    expect(all.flatMap((x) => x.busy)).toEqual(ids);
  });

  it('키가 없으면 캐시만 쓰고 셀을 임대하지 않는다', async () => {
    const { userId } = await user();
    const cov = await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: null, fetchText: fakeApi().fetchText },
    );
    expect(cov.reasons).toEqual(['PROVIDER_NOT_CONFIGURED']);
    const { count } = await admin.from('place_cache_cells').select('cell_id', { count: 'exact', head: true });
    expect(count).toBe(0);
  });

  it('캐시 상한을 넘으면 오래 안 쓴 셀부터 지운다(장소도 함께)', async () => {
    const { userId } = await user();
    await ensureAreaCached(
      { ...ULSAN, radiusM: 100, userId },
      { db: service, serviceKey: KEY, fetchText: fakeApi({ n: 5 }).fetchText },
    );
    await admin.from('place_cache_cells').update({ last_accessed_at: '2026-01-01T00:00:00Z' }).eq('cell_id', HOME.id);
    const r = await admin.rpc('place_cache_evict', { p_max_places: 3 });
    expect(r.data).toBeGreaterThanOrEqual(1);
    const { count } = await admin
      .from('places')
      .select('id', { count: 'exact', head: true })
      .eq('cache_cell_id', HOME.id);
    expect(count).toBe(0);
  });
});

describe('캐시 권한·검증', () => {
  it('로그인 사용자는 캐시 RPC를 부를 수 없다', async () => {
    const { client, userId } = await user();
    for (const [fn, args] of [
      [
        'place_cache_claim',
        {
          p_user_id: userId,
          p_cell_ids: [HOME.id],
          p_ttl_days: 30,
          p_lease_sec: 60,
          p_user_hourly_cap: 10,
          p_fetch_enabled: true,
        },
      ],
      ['api_budget_take', { p_source_code: 'sbiz-api', p_calls: 1, p_daily_cap: 100 }],
      [
        'place_cache_store',
        { p_cell_id: HOME.id, p_places: [], p_data_as_of: null as unknown as string, p_api_calls: 0 },
      ],
      ['place_cache_evict', { p_max_places: 0 }],
    ] as const) {
      const r = await client.rpc(fn, args);
      expect(r.error, fn).not.toBeNull();
    }
  });

  it('캐시 테이블을 직접 읽을 수 없다', async () => {
    const { client } = await user();
    for (const t of ['place_cache_cells', 'provider_api_usage', 'place_cache_user_usage']) {
      const r = await client.from(t).select('*').limit(1);
      expect(r.error, t).not.toBeNull();
    }
  });

  it('임대하지 않은 셀에는 저장할 수 없고, 잘못된 셀 ID는 거부한다', async () => {
    const { userId } = await user();
    expect(
      await expectRpcError(
        admin.rpc('place_cache_store', {
          p_cell_id: HOME.id,
          p_places: [],
          p_data_as_of: null as unknown as string,
          p_api_calls: 0,
        }),
      ),
    ).toBe('NOT_FOUND');
    expect(
      await expectRpcError(
        admin.rpc('place_cache_claim', {
          p_user_id: userId,
          p_cell_ids: ['x:1:2'],
          p_ttl_days: 30,
          p_lease_sec: 60,
          p_user_hourly_cap: 10,
          p_fetch_enabled: true,
        }),
      ),
    ).toBe('INVALID_INPUT');
  });
});
