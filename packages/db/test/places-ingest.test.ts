// T06 수직 슬라이스: 가상 fixture → 정규화 → 수집 RPC → PostGIS 검색. 실제 로컬 Supabase로 실행한다.
import { readFileSync } from 'node:fs';
import { activitySearchResponse } from '@now/contracts';
import { runStandardIngest } from '@now/ingest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it } from 'vitest';
import { adminClient, anonClient, expectRpcError, signInAnon } from './helpers.ts';

const REF = '2026-12-07';
const fixture = (name: string) =>
  readFileSync(new URL(`../../providers/test/fixtures/${name}`, import.meta.url)) as Uint8Array;
const EVENT_CSV = fixture('std-event.sample.csv');
const FESTIVAL_CSV = fixture('std-festival.sample.csv');
const admin = adminClient();
const service = admin as unknown as SupabaseClient;

/** 가상 fixture CSV에서 제목이 needle인 행을 뺀다 */
function withoutRow(bytes: Uint8Array, needle: string): Uint8Array {
  const lines = new TextDecoder().decode(bytes).split('\n');
  return new TextEncoder().encode(lines.filter((l) => !l.startsWith(`${needle},`)).join('\n'));
}

/** 가상 공연행사 n건(울산 부근) */
function syntheticEvents(n: number): Uint8Array {
  const header = (new TextDecoder().decode(EVENT_CSV).split(/\r?\n/)[0] ?? '').trim();
  const cols = header.split(',');
  const rows = Array.from({ length: n }, (_, i) => {
    const v: Record<string, string> = {
      행사명: `[가상] 대량 공연 ${i}`,
      장소: `가상 홀 ${i}`,
      행사시작일자: '2026-12-10',
      행사종료일자: '2026-12-20',
      위도: (35.5 + i * 0.001).toFixed(4),
      경도: '129.3',
      소재지도로명주소: '울산광역시 남구 가상로',
      제공기관코드: '9990009',
      제공기관명: '가상시',
    };
    return cols.map((c) => v[c] ?? '').join(',');
  });
  return new TextEncoder().encode([header, ...rows].join('\n'));
}

async function ingest(kind: 'festival' | 'event', bytes: Uint8Array, opt: { ref?: string; complete?: boolean } = {}) {
  return runStandardIngest(service, {
    kind,
    bytes,
    referenceDate: opt.ref ?? REF,
    completeSnapshot: opt.complete ?? true,
  });
}

async function search(
  db: SupabaseClient | ReturnType<typeof adminClient>,
  over: Record<string, unknown> = {},
): Promise<ReturnType<typeof activitySearchResponse.parse>> {
  const r = await (db as SupabaseClient).rpc('search_activities', {
    p_lat: 35.5384,
    p_lng: 129.3114,
    p_radius_m: 3000,
    p_from: '2026-12-07',
    p_to: '2026-12-31',
    ...over,
  });
  if (r.error) throw new Error(r.error.message);
  return activitySearchResponse.parse(r.data);
}

beforeEach(async () => {
  // 수집 관련 테이블만 비운다(세션 테이블은 건드리지 않는다)
  for (const t of ['activities', 'places', 'data_sync_runs'] as const) {
    const { error } = await admin.from(t).delete().not('id', 'is', null);
    if (error) throw new Error(error.message);
  }
});

describe('수집', () => {
  it('가상 fixture: 6건 저장, 6건 격리(값은 남기지 않음)', async () => {
    const s = await ingest('event', EVENT_CSV);
    expect(s).toMatchObject({ status: 'SUCCESS', counts: { inserted: 6, rejected: 6, skippedEnded: 1 } });
    const q = await admin.from('data_quarantine').select('row_number, reason_code, field, redacted_payload');
    expect(q.data?.map((x) => x.reason_code).sort()).toEqual(
      ['COORD_MISSING', 'COORD_SWAPPED', 'DUPLICATE', 'END_BEFORE_START', 'INVALID_DATE', 'MISSING_NAME'].sort(),
    );
    expect(q.data?.every((x) => x.redacted_payload === null)).toBe(true);
    const places = await admin.from('places').select('id', { count: 'exact', head: true });
    expect(places.count).toBe(4);
  });

  it('같은 파일을 다시 넣으면 새로 만들지 않고 갱신한다(멱등)', async () => {
    await ingest('event', EVENT_CSV);
    const s = await ingest('event', EVENT_CSV);
    expect(s.counts).toMatchObject({ inserted: 0, updated: 6, deactivatedMissing: 0 });
    const a = await admin.from('activities').select('id', { count: 'exact', head: true });
    expect(a.count).toBe(6);
  });

  it('완전한 스냅샷에서 빠진 행사는 비활성, 부분 스냅샷이면 그대로', async () => {
    await ingest('event', EVENT_CSV);
    const { db } = await signInAnon();
    const partial = await ingest('event', withoutRow(EVENT_CSV, '[가상] 소극장 연극'), { complete: false });
    expect(partial.counts.deactivatedMissing).toBe(0);
    expect((await search(db)).items.map((i) => i.title)).toContain('[가상] 소극장 연극');

    const full = await ingest('event', withoutRow(EVENT_CSV, '[가상] 소극장 연극'));
    expect(full).toMatchObject({ status: 'SUCCESS', counts: { deactivatedMissing: 1 } });
    expect((await search(db)).items.map((i) => i.title)).not.toContain('[가상] 소극장 연극');

    // 다시 나타나면 활성으로 돌아온다
    await ingest('event', EVENT_CSV);
    expect((await search(db)).items.map((i) => i.title)).toContain('[가상] 소극장 연극');
  });

  it('한꺼번에 많이 사라지면 PARTIAL로 끝내고 비활성하지 않는다', async () => {
    await ingest('event', syntheticEvents(30));
    const s = await ingest('event', syntheticEvents(3));
    expect(s).toMatchObject({ status: 'PARTIAL', errorCode: 'SNAPSHOT_SHRANK', counts: { deactivatedMissing: 0 } });
    const active = await admin.from('activities').select('id', { count: 'exact', head: true }).eq('active', true);
    expect(active.count).toBe(30);
  });

  it('기준일이 지나 끝난 행사는 비활성', async () => {
    await ingest('event', EVENT_CSV);
    const s = await ingest('event', EVENT_CSV, { ref: '2026-12-21' });
    // 기준일 전 종료 행은 좌표·중복 검사 전에 건너뛴다(8행). 이미 저장된 것 중 4건(음악회 2, 옛 시도명, 먼 곳)은 비활성
    expect(s.counts).toMatchObject({ skippedEnded: 8, deactivatedEnded: 4, deactivatedMissing: 0 });
    const active = await admin.from('activities').select('title').eq('active', true).order('title');
    expect(active.data?.map((x) => x.title)).toEqual(['[가상] 같은 장소 두 번째 공연', '[가상] 소극장 연극']);
  });

  it('같은 출처 수집은 동시에 하나만', async () => {
    const begin = () =>
      admin.rpc('ingest_begin', {
        p_source_code: 'std-event',
        p_input_sha256: 'a'.repeat(64),
        p_reference_date: REF,
        p_mapping_version: 'test',
      });
    expect((await begin()).error).toBeNull();
    expect(await expectRpcError(begin())).toBe('INVALID_STATE');
  });
});

describe('권한', () => {
  it('로그인 사용자는 수집 RPC를 부를 수 없다', async () => {
    const { db } = await signInAnon();
    const r = await db.rpc('ingest_begin', {
      p_source_code: 'std-event',
      p_input_sha256: 'a'.repeat(64),
      p_reference_date: REF,
      p_mapping_version: 'x',
    });
    expect(r.error?.code).toBe('42501');
  });

  it('장소·활동·출처 테이블을 직접 읽을 수 없다(검색 RPC만)', async () => {
    const { db } = await signInAnon();
    for (const t of ['activities', 'places', 'data_sources', 'data_quarantine', 'data_sync_runs'] as const) {
      expect((await db.from(t).select('id')).error?.code).toBe('42501');
    }
  });

  it('로그인하지 않으면 검색할 수 없다', async () => {
    const r = await anonClient().rpc('search_activities', {
      p_lat: 35.5,
      p_lng: 129.3,
      p_radius_m: 1000,
      p_from: REF,
      p_to: REF,
    });
    expect(r.error?.code).toBe('42501');
  });
});

describe('검색', () => {
  it('반경·기간 안의 활동을 거리순으로, 출처·품질과 함께', async () => {
    await ingest('event', EVENT_CSV);
    const { db } = await signInAnon();
    const r = await search(db);
    // 같은 장소(거리 0) 두 건은 시작일도 같아 순서가 정해지지 않는다. 그다음이 1.7km 소극장
    expect(
      r.items
        .slice(0, 2)
        .map((i) => i.title)
        .sort(),
    ).toEqual(['[가상] 시시청 광장 음악회', '[가상] 시청 광장 음악회']);
    expect(r).toMatchObject({ total: 3, truncated: false });
    const concert = r.items.find((i) => i.title === '[가상] 시청 광장 음악회');
    const play = r.items[2];
    expect(play?.title).toBe('[가상] 소극장 연극');
    expect(concert).toMatchObject({
      localStartTime: '19:30',
      fee: { label: 'FREE', text: null },
      quality: { schedule: 'START_TIME_LISTED', price: 'LABEL_ONLY', reservation: 'UNKNOWN' },
      place: { distanceM: 0, regionCode: '31' },
      source: { code: 'std-event', providerOrg: '가상시', dataAsOf: '2026-11-01' },
    });
    expect(play?.place.distanceM).toBeGreaterThan(1500);
    expect(play?.place.distanceM).toBeLessThan(2000);
    expect(play).toMatchObject({ fee: { label: 'PAID', text: '전석 10000원' }, quality: { price: 'TEXT_ONLY' } });
    expect(r.sources).toEqual([
      expect.objectContaining({ code: 'std-event', referenceDate: REF }),
      expect.objectContaining({ code: 'std-festival', lastSuccessAt: null }),
    ]);
  });

  it('기간·분류 필터와 limit', async () => {
    await ingest('event', EVENT_CSV);
    await ingest('festival', FESTIVAL_CSV);
    const { db } = await signInAnon();
    expect((await search(db, { p_categories: ['FESTIVAL'] })).items.map((i) => i.title)).toEqual([
      '[가상] 강변 불꽃축제',
    ]);
    const jan = await search(db, { p_from: '2027-01-01', p_to: '2027-01-31' });
    expect(jan.items.map((i) => i.title)).toEqual(['[가상] 같은 장소 두 번째 공연']);
    const one = await search(db, { p_limit: 1 });
    expect(one).toMatchObject({ total: 4, truncated: true });
    expect(one.items).toHaveLength(1);
  });

  it('javascript: 홈페이지는 저장되지 않는다', async () => {
    await ingest('event', EVENT_CSV);
    const { db } = await signInAnon();
    const jan = await search(db, { p_from: '2027-01-01', p_to: '2027-01-31' });
    expect(jan.items[0]?.homepageUrl).toBeNull();
  });

  it.each([
    ['반경 50km 초과', { p_radius_m: 60000 }],
    ['반경 100m 미만', { p_radius_m: 50 }],
    ['기간 92일 초과', { p_from: '2026-12-01', p_to: '2027-04-01' }],
    ['기간 역순', { p_from: '2026-12-31', p_to: '2026-12-01' }],
    ['모르는 분류', { p_categories: ['CAFE'] }],
    ['빈 분류 배열', { p_categories: [] }],
    ['limit 101', { p_limit: 101 }],
    ['위도 범위 밖', { p_lat: 129.3 }],
  ])('입력 검증: %s → INVALID_INPUT', async (_n, over) => {
    const { db } = await signInAnon();
    const call = db.rpc('search_activities', {
      p_lat: 35.5,
      p_lng: 129.3,
      p_radius_m: 1000,
      p_from: REF,
      p_to: REF,
      ...over,
    } as never);
    expect(await expectRpcError(call)).toBe('INVALID_INPUT');
  });

  it('데이터가 없으면 빈 배열과 출처 상태(오류 아님)', async () => {
    const { db } = await signInAnon();
    const r = await search(db, { p_lat: 37.5, p_lng: 127.0 });
    expect(r).toMatchObject({ items: [], total: 0, truncated: false });
  });
});
