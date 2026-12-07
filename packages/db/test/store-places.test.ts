// T06b 상시 장소: 가상 상가 fixture → 정규화 → ingest_place_upsert → search_places. 실제 로컬 Supabase로 실행한다.
import { readFileSync } from 'node:fs';
import { Readable } from 'node:stream';
import { placeSearchResponse } from '@now/contracts';
import { runStoreIngest } from '@now/ingest/stores';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import { adminClient, anonClient, expectRpcError, signInAnon } from './helpers.ts';

const STORE_CSV = readFileSync(
  new URL('../../providers/test/fixtures/sbiz-stores.sample.csv', import.meta.url),
  'utf8',
);
const [HEADER = ''] = STORE_CSV.split(/\r?\n/).filter((l) => l.trim());
const admin = adminClient();
const service = admin as unknown as SupabaseClient;
const ULSAN = { p_lat: 35.539, p_lng: 129.311 };

function csvInput(text: string, label = 'fixture.csv') {
  return { label, open: () => Readable.from([Buffer.from(text, 'utf8')]) };
}

/** 가상 카페 n건(울산 부근). 상가업소번호는 prefix + 순번 */
function syntheticCafes(n: number, prefix = 'MA9'): string {
  const cols = HEADER.split(',').map((c) => c.replaceAll('"', ''));
  const rows = Array.from({ length: n }, (_, i) => {
    const v: Record<string, string> = {
      상가업소번호: `${prefix}${String(i).padStart(12, '0')}`,
      상호명: `[가상] 대량 카페 ${i}`,
      상권업종소분류코드: 'I21201',
      상권업종소분류명: '카페',
      시도코드: '31',
      도로명주소: '울산광역시 남구 가상로',
      위도: (35.5 + i * 0.0005).toFixed(5),
      경도: '129.3',
    };
    return cols.map((c) => `"${v[c] ?? ''}"`).join(',');
  });
  return [HEADER, ...rows].join('\n');
}

async function ingest(text: string, opt: { complete?: boolean; asOf?: string } = {}) {
  return runStoreIngest(service, {
    inputs: [csvInput(text)],
    dataAsOf: opt.asOf ?? '2026-09-30',
    referenceDate: '2026-12-07',
    completeSnapshot: opt.complete ?? true,
  });
}

async function search(db: SupabaseClient, over: Record<string, unknown> = {}) {
  const r = await db.rpc('search_places', { ...ULSAN, p_radius_m: 3000, ...over });
  if (r.error) throw new Error(r.error.message);
  return placeSearchResponse.parse(r.data);
}

beforeEach(async () => {
  for (const t of ['activities', 'places', 'data_sync_runs'] as const) {
    const { error } = await admin.from(t).delete().not('id', 'is', null);
    if (error) throw new Error(error.message);
  }
});

describe('상가 수집', () => {
  it('가상 fixture: 허용 업종 5건 저장, 제외 업종 2건 건너뜀, 5건 격리', async () => {
    const s = await ingest(STORE_CSV);
    expect(s).toMatchObject({
      status: 'SUCCESS',
      counts: { rows: 12, skippedClass: 2, normalized: 5, rejected: 5, inserted: 5, updated: 0, seen: 5 },
      byCategory: { CAFE: 1, RESTAURANT: 1, ENTERTAINMENT: 1, SPORTS_LEISURE: 1, PUB: 1 },
    });
    const q = await admin
      .from('data_quarantine')
      .select('reason_code, field, redacted_payload')
      .eq('sync_run_id', s.runId);
    expect(q.data?.map((x) => x.reason_code).sort()).toEqual([
      'COORD_MISSING',
      'COORD_SWAPPED',
      'DUPLICATE',
      'MISSING_NAME',
      'UNKNOWN_REGION',
    ]);
    expect(q.data?.every((x) => x.redacted_payload === null)).toBe(true);
  });

  it('같은 파일을 다시 넣으면 새로 만들지 않고, 바뀐 값이 없으면 장소 행을 다시 쓰지 않는다(멱등)', async () => {
    await ingest(STORE_CSV);
    const s = await ingest(STORE_CSV);
    expect(s.counts).toMatchObject({ inserted: 0, updated: 0, seen: 5, deactivatedMissing: 0 });
    const { count } = await admin.from('places').select('id', { count: 'exact', head: true });
    expect(count).toBe(5);
  });

  it('상호명이 바뀐 업소는 같은 장소로 갱신한다', async () => {
    await ingest(STORE_CSV);
    const s = await ingest(STORE_CSV.replace('[가상] 광장 카페"', '[가상] 광장 카페 새이름"'));
    expect(s.counts).toMatchObject({ inserted: 0, updated: 1 });
    const { data } = await admin.from('places').select('name').eq('category_code', 'CAFE');
    expect(data?.map((x) => x.name)).toEqual(['[가상] 광장 카페 새이름']);
  });

  it('완전한 스냅샷에서 빠진 업소는 비활성, 다시 보이면 활성', async () => {
    await ingest(syntheticCafes(100));
    const fewer = syntheticCafes(90);
    const s = await ingest(fewer);
    expect(s.counts).toMatchObject({ seen: 90, missingActive: 10, deactivatedMissing: 10 });
    const back = await ingest(syntheticCafes(100));
    // 다시 보인 10곳만 바뀐다(비활성 → 활성)
    expect(back.counts).toMatchObject({ inserted: 0, updated: 10, seen: 100, deactivatedMissing: 0 });
    const { count } = await admin.from('places').select('id', { count: 'exact', head: true }).eq('active', true);
    expect(count).toBe(100);
  });

  it('부분 스냅샷이면 빠진 업소를 그대로 둔다', async () => {
    await ingest(syntheticCafes(100));
    const s = await ingest(syntheticCafes(50), { complete: false });
    expect(s.counts).toMatchObject({ missingActive: 50, deactivatedMissing: 0 });
  });

  it('한꺼번에 30% 넘게 사라지면 PARTIAL로 끝내고 비활성하지 않는다', async () => {
    await ingest(syntheticCafes(100));
    const s = await ingest(syntheticCafes(60));
    expect(s).toMatchObject({ status: 'PARTIAL', errorCode: 'SNAPSHOT_SHRANK', counts: { deactivatedMissing: 0 } });
  });

  it('행사 출처와 섞이지 않는다: 행사 수집 RPC는 상가 출처를 거부한다', async () => {
    const run = await admin.rpc('ingest_begin', {
      p_source_code: 'sbiz-stores',
      p_input_sha256: 'a'.repeat(64),
      p_reference_date: '2026-12-07',
      p_mapping_version: 'test',
    });
    expect(run.error).toBeNull();
    const r = await admin.rpc('ingest_upsert', {
      p_run_id: run.data as string,
      p_activities: [
        {
          externalId: 'x:1',
          categoryCode: 'FESTIVAL',
          title: '[가상] 섞임',
          eventStartDate: '2026-12-10',
          eventEndDate: '2026-12-11',
          feeLabel: 'UNKNOWN',
          venue: { key: 'x:v', name: '[가상] 장소', latitude: 35.5, longitude: 129.3 },
          provider: { orgCode: 'x', orgName: 'x' },
        },
      ],
    });
    expect(r.error?.message).toBe('INVALID_STATE');
  });

  it('범위를 벗어난 값은 배치 전체를 거부한다', async () => {
    const run = await admin.rpc('ingest_begin', {
      p_source_code: 'sbiz-stores',
      p_input_sha256: 'b'.repeat(64),
      p_reference_date: '2026-12-07',
      p_mapping_version: 'test',
    });
    const bad = {
      externalId: 'MA1',
      name: '[가상] 잘못',
      category: 'NIGHTCLUB',
      latitude: 35.5,
      longitude: 129.3,
      regionCode: '31',
    };
    const r = await admin.rpc('ingest_place_upsert', {
      p_run_id: run.data as string,
      p_places: [bad],
      p_data_as_of: '2026-09-30',
    });
    expect(r.error?.message).toBe('INVALID_INPUT');
    const { count } = await admin.from('places').select('id', { count: 'exact', head: true });
    expect(count).toBe(0);
  });
});

describe('상가 권한', () => {
  it('로그인 사용자는 장소 수집 RPC를 부를 수 없다', async () => {
    const client = (await signInAnon()).db as unknown as SupabaseClient;
    const r = await client.rpc('ingest_place_upsert', {
      p_run_id: '00000000-0000-0000-0000-000000000000',
      p_places: [],
      p_data_as_of: '2026-09-30',
    });
    expect(r.error).not.toBeNull();
  });

  it('로그인하지 않으면 장소를 검색할 수 없다', async () => {
    const r = await anonClient().rpc('search_places', { ...ULSAN, p_radius_m: 1000 });
    expect(r.error).not.toBeNull();
  });
});

describe('장소 검색', () => {
  it('반경 안 장소를 거리순으로, 출처·품질(운영시간·가격 미확인)과 함께', async () => {
    await ingest(STORE_CSV);
    const client = (await signInAnon()).db as unknown as SupabaseClient;
    const r = await search(client);
    expect(r.items.map((x) => [x.name, x.categoryCode])).toEqual([
      ['[가상] 광장 카페', 'CAFE'],
      ['[가상] 국밥집 시청점', 'RESTAURANT'],
      ['[가상] 동네 노래방', 'ENTERTAINMENT'],
    ]);
    const [cafe] = r.items;
    expect(cafe).toMatchObject({
      categoryDetail: '카페',
      floor: '1',
      regionCode: '31',
      distanceM: 0,
      source: { code: 'sbiz-stores', dataAsOf: '2026-09-30' },
      quality: { hours: 'UNKNOWN', price: 'UNKNOWN', reservation: 'UNKNOWN', openStatus: 'REGISTERED_AT_SOURCE_DATE' },
    });
    expect(r).toMatchObject({ total: 3, totalCapped: false, truncated: false });
    expect(r.sources.find((x) => x.code === 'sbiz-stores')).toMatchObject({ referenceDate: '2026-12-07' });
  });

  it('분류 필터와 limit', async () => {
    await ingest(syntheticCafes(30));
    await ingest(STORE_CSV, { complete: false });
    const client = (await signInAnon()).db as unknown as SupabaseClient;
    const cafes = await search(client, { p_categories: ['CAFE'], p_limit: 5, p_radius_m: 20000 });
    expect(cafes.items).toHaveLength(5);
    expect(cafes.items.every((x) => x.categoryCode === 'CAFE')).toBe(true);
    expect(cafes).toMatchObject({ total: 31, truncated: true });
    const dist = cafes.items.map((x) => x.distanceM);
    expect([...dist].sort((a, b) => a - b)).toEqual(dist);
    const food = await search(client, { p_categories: ['RESTAURANT', 'PUB'] });
    expect(food.items.map((x) => x.categoryCode)).toEqual(['RESTAURANT']);
  });

  it('비활성 장소와 행사용 장소(VENUE)는 나오지 않는다', async () => {
    await ingest(syntheticCafes(100));
    await ingest(syntheticCafes(90));
    const client = (await signInAnon()).db as unknown as SupabaseClient;
    const r = await search(client, { p_radius_m: 20000, p_limit: 100 });
    expect(r.total).toBe(90);
    expect(r.items.some((x) => x.name === '[가상] 대량 카페 95')).toBe(false);
  });

  it('입력 검증: 반경·limit·분류', async () => {
    const client = (await signInAnon()).db as unknown as SupabaseClient;
    expect(await expectRpcError(client.rpc('search_places', { ...ULSAN, p_radius_m: 50 }))).toBe('INVALID_INPUT');
    expect(await expectRpcError(client.rpc('search_places', { ...ULSAN, p_radius_m: 20001 }))).toBe('INVALID_INPUT');
    expect(await expectRpcError(client.rpc('search_places', { ...ULSAN, p_radius_m: 1000, p_limit: 101 }))).toBe(
      'INVALID_INPUT',
    );
    expect(
      await expectRpcError(client.rpc('search_places', { ...ULSAN, p_radius_m: 1000, p_categories: ['VENUE'] })),
    ).toBe('INVALID_INPUT');
  });

  it('데이터가 없으면 빈 배열과 출처 상태(오류 아님)', async () => {
    const client = (await signInAnon()).db as unknown as SupabaseClient;
    const r = await search(client);
    expect(r).toMatchObject({ items: [], total: 0, truncated: false });
    expect(r.sources.map((x) => [x.code, x.lastSuccessAt])).toEqual([
      ['sbiz-api', null],
      ['sbiz-stores', null],
    ]);
  });
});
