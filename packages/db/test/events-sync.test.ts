// T06d 표준데이터 API 일일 동기화: 공통 수집부 + 실제 로컬 Supabase 수집 RPC + 가짜 API(fetchText 주입).
// Edge Function events-sync 핸들러도 같은 방식으로 실행한다(Deno 런타임은 실행하지 않음, PROGRESS T06c·T06d 참고).
// 가짜 API 응답은 가상 CSV fixture를 영문 항목명으로 바꾼 것이다. 실제 API는 부르지 않는다.
import { normalizeStandardEvents, type RpcClient, stdItemToRecord, syncStandardEvents } from '@now/providers';
import { beforeEach, describe, expect, it } from 'vitest';
import { handle } from '../../../supabase/functions/events-sync/handler.ts';
import { GATEWAY_KEY_JSON } from '../../providers/test/fixtures/sbiz-api.ts';
import { fakeStdApi, stdApiItems } from '../../providers/test/fixtures/std-api.ts';
import { adminClient } from './helpers.ts';

const admin = adminClient();
const service = admin as unknown as RpcClient;
const REF = '2026-12-07';
const KEY = 'dummy-key';
const SECRET = 'test-sync-secret-0123456789abcdef0123';

async function activeCount(sourceCode: string): Promise<number> {
  const src = await admin.from('data_sources').select('id').eq('code', sourceCode).single();
  const r = await admin
    .from('activity_sources')
    .select('activity_id, activities!inner(active)', { count: 'exact', head: true })
    .eq('source_id', src.data?.id as string)
    .eq('activities.active', true);
  if (r.error) throw new Error(r.error.message);
  return r.count ?? 0;
}

async function lastRun(sourceCode: string) {
  const src = await admin.from('data_sources').select('id').eq('code', sourceCode).single();
  const r = await admin
    .from('data_sync_runs')
    .select('status, error_code, counts')
    .eq('source_id', src.data?.id as string)
    .order('started_at', { ascending: false })
    .limit(1)
    .single();
  return r.data as { status: string; error_code: string | null; counts: Record<string, unknown> };
}

beforeEach(async () => {
  for (const t of [
    'activity_sources',
    'activities',
    'place_sources',
    'places',
    'data_quarantine',
    'data_sync_runs',
  ] as const) {
    const col = t === 'activity_sources' ? 'activity_id' : t === 'place_sources' ? 'place_id' : 'id';
    const { error } = await admin.from(t).delete().not(col, 'is', null);
    if (error) throw new Error(error.message);
  }
});

describe('표준데이터 API 동기화', () => {
  it('여러 쪽을 받아 파일 수집과 같은 규칙으로 저장하고, 같은 내용을 다시 받으면 새 행이 없다', async () => {
    const api = fakeStdApi({ event: stdApiItems('event') }, 5);
    const first = await syncStandardEvents('event', {
      db: service,
      fetchText: api.fetchText,
      serviceKey: KEY,
      referenceDate: REF,
      numOfRows: 5,
    });
    expect(first).toMatchObject({ kind: 'event', status: 'SUCCESS', totalCount: stdApiItems('event').length });
    if (!('counts' in first)) throw new Error('결과 형식');
    expect(first.counts.inserted).toBeGreaterThan(0);
    expect(await activeCount('std-event')).toBe(first.counts.normalized);
    const run = await lastRun('std-event');
    expect(run.counts).toMatchObject({ via: 'API', apiCalls: first.apiCalls });
    expect(JSON.stringify(run.counts)).not.toContain(KEY);

    const second = await syncStandardEvents('event', {
      db: service,
      fetchText: api.fetchText,
      serviceKey: KEY,
      referenceDate: REF,
      numOfRows: 5,
    });
    // T06 ingest_upsert는 이미 있는 행을 내용이 같아도 updated로 센다(마지막 확인 시각 갱신). 새 행은 없다
    expect(second).toMatchObject({ status: 'SUCCESS', counts: { inserted: 0, updated: first.counts.normalized } });
    expect(await activeCount('std-event')).toBe(first.counts.normalized);
  });

  it('다음 날 원천에서 사라진 행사는 비활성(완전한 스냅샷)', async () => {
    const items = stdApiItems('event');
    // 저장되는 행 하나를 고른다(제목이 한 번만 나오는 행. 중복 행이 있으면 빼도 다른 행이 대신 저장된다)
    const norm = await normalizeStandardEvents(
      'event',
      items.map((x) => stdItemToRecord('event', x)),
      REF,
    );
    const unique = norm.activities.find((a) => items.filter((x) => x.eventNm === a.title).length === 1);
    const storedIdx = items.findIndex((x) => x.eventNm === unique?.title);
    expect(storedIdx).toBeGreaterThanOrEqual(0);
    await syncStandardEvents('event', {
      db: service,
      fetchText: fakeStdApi({ event: items }, 1000).fetchText,
      serviceKey: KEY,
      referenceDate: REF,
    });
    const before = await activeCount('std-event');
    const r = await syncStandardEvents('event', {
      db: service,
      fetchText: fakeStdApi({ event: items.filter((_, i) => i !== storedIdx) }, 1000).fetchText,
      serviceKey: KEY,
      referenceDate: REF,
    });
    expect(r).toMatchObject({ status: 'SUCCESS' });
    if (!('counts' in r)) throw new Error('결과 형식');
    expect(await activeCount('std-event')).toBe(r.counts.normalized);
    expect(before - r.counts.normalized).toBe(1);
    expect(r.counts.deactivatedMissing).toBe(1);
  });

  it('조회에 실패하면 기존 행사를 그대로 두고 FAILED 실행만 남긴다', async () => {
    await syncStandardEvents('event', {
      db: service,
      fetchText: fakeStdApi({ event: stdApiItems('event') }, 1000).fetchText,
      serviceKey: KEY,
      referenceDate: REF,
    });
    const before = await activeCount('std-event');
    const r = await syncStandardEvents('event', {
      db: service,
      fetchText: async () => ({ status: 403, text: GATEWAY_KEY_JSON }),
      serviceKey: KEY,
      referenceDate: REF,
    });
    expect(r).toMatchObject({ status: 'FAILED', fetchError: 'GATEWAY_30' });
    expect(await activeCount('std-event')).toBe(before);
    expect(await lastRun('std-event')).toMatchObject({ status: 'FAILED', counts: { fetchError: 'GATEWAY_30' } });
  });

  it('키가 없으면 호출·실행 기록 없이 건너뛴다', async () => {
    const api = fakeStdApi({ festival: stdApiItems('festival') }, 1000);
    expect(
      await syncStandardEvents('festival', {
        db: service,
        fetchText: api.fetchText,
        serviceKey: null,
        referenceDate: REF,
      }),
    ).toEqual({
      kind: 'festival',
      status: 'SKIPPED',
      reason: 'PROVIDER_NOT_CONFIGURED',
    });
    expect(api.urls).toEqual([]);
  });
});

describe('events-sync 핸들러', () => {
  const post = (auth?: string) =>
    new Request('http://local/functions/v1/events-sync', {
      method: 'POST',
      headers: auth ? { authorization: auth } : {},
    });
  const deps = (over = {}) => ({
    syncSecret: SECRET,
    serviceDb: service,
    fetchText: fakeStdApi({ festival: stdApiItems('festival'), event: stdApiItems('event') }, 1000).fetchText,
    serviceKey: KEY,
    now: () => new Date('2026-12-06T18:17:00Z'),
    ...over,
  });

  it('비밀이 맞으면 축제·공연행사를 모두 동기화하고 서울 날짜를 기준일로 쓴다', async () => {
    const res = await handle(post(`Bearer ${SECRET}`), deps());
    expect(res.status).toBe(200);
    const body = (await res.json()) as { referenceDate: string; results: { kind: string; status: string }[] };
    expect(body.referenceDate).toBe('2026-12-07');
    expect(body.results.map((x) => [x.kind, x.status])).toEqual([
      ['festival', 'SUCCESS'],
      ['event', 'SUCCESS'],
    ]);
    expect(JSON.stringify(body)).not.toContain(KEY);
    expect(JSON.stringify(body)).not.toContain(SECRET);
  });

  it('비밀이 없거나 틀리면 401, 서버 비밀 미설정·짧으면 503, GET은 405', async () => {
    expect((await handle(post(), deps())).status).toBe(401);
    expect((await handle(post(`Bearer ${SECRET}x`), deps())).status).toBe(401);
    expect((await handle(post(`Bearer ${SECRET}`), deps({ syncSecret: null }))).status).toBe(503);
    expect((await handle(post('Bearer short'), deps({ syncSecret: 'short' }))).status).toBe(503);
    expect((await handle(new Request('http://local/x'), deps())).status).toBe(405);
  });
});
