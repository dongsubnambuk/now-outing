// T07 웹 데이터 계층 ↔ 실제 로컬 Supabase. 브라우저 코드의 searchEvents를 그대로 부른다.
// 로컬 스택(pnpm db:start)이 필요하다. 단위 테스트(pnpm test)에 넣지 않고 pnpm db:test에서 돈다.
// 익명 로그인(ensureSession) → search_activities RPC → 계약(Zod) 검증까지 한 흐름으로 확인한다.
// places-nearby(Edge Function)는 places-nearby-handler.test.ts가 핸들러 단위로 확인한다(로컬 functions serve 미사용).
import { readFileSync } from 'node:fs';
import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { adminClient, anonClient } from '../../../packages/db/test/helpers.ts';
import { runStandardIngest } from '../../../scripts/ingest/src/run.ts';
import { DiscoveryError, searchEvents } from '../src/features/discovery/api.ts';

const REF = '2026-12-07';
const admin = adminClient();
const service = admin as unknown as SupabaseClient;
const EVENT_CSV = readFileSync(
  new URL('../../../packages/providers/test/fixtures/std-event.sample.csv', import.meta.url),
) as Uint8Array;

beforeAll(async () => {
  for (const t of ['activities', 'places', 'data_sync_runs'] as const) {
    const { error } = await admin.from(t).delete().not('id', 'is', null);
    if (error) throw new Error(error.message);
  }
  await runStandardIngest(service, { kind: 'event', bytes: EVENT_CSV, referenceDate: REF, completeSnapshot: true });
});

// fixture 행사는 울산 남구 부근(places-ingest.test.ts와 같은 파일)
const Q = { lat: 35.5384, lng: 129.3114, from: REF, to: '2026-12-31', limit: 50 };

describe('웹 searchEvents ↔ 로컬 스택', () => {
  it('세션이 없는 새 클라이언트도 익명 로그인 후 검색한다', async () => {
    const sb = anonClient() as unknown as SupabaseClient;
    expect((await sb.auth.getSession()).data.session).toBeNull();
    const r = await searchEvents(sb, Q);
    expect(r.items.length).toBeGreaterThan(0);
    expect((await sb.auth.getSession()).data.session?.user.is_anonymous).toBe(true);
    // 가까운 순, 반경 50km 안
    const d = r.items.map((i) => i.place.distanceM);
    expect([...d].sort((a, b) => a - b)).toEqual(d);
    expect(Math.max(...d)).toBeLessThanOrEqual(50_000);
    // 원천에 없는 정보는 미확인으로 온다
    for (const i of r.items) expect(i.quality.reservation).toBe('UNKNOWN');
  });

  it('분류 필터가 적용된다', async () => {
    const sb = anonClient() as unknown as SupabaseClient;
    const fest = await searchEvents(sb, { ...Q, kinds: ['FESTIVAL'] });
    expect(fest.items.every((i) => i.categoryCode === 'FESTIVAL')).toBe(true);
    const perf = await searchEvents(sb, { ...Q, kinds: ['PERFORMANCE_EVENT'] });
    expect(perf.items.length).toBeGreaterThan(0);
  });

  it('행사가 없는 지역은 빈 목록(오류 아님)과 출처 상태를 준다', async () => {
    const sb = anonClient() as unknown as SupabaseClient;
    const r = await searchEvents(sb, { ...Q, lat: 33.4996, lng: 126.5312 });
    expect(r.items).toEqual([]);
    expect(r.sources.some((s) => s.lastSuccessAt !== null)).toBe(true);
  });

  it('범위 밖 입력은 INVALID_INPUT(재시도 안 함)', async () => {
    const sb = anonClient() as unknown as SupabaseClient;
    const e = await searchEvents(sb, { ...Q, lat: 129.3 }).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(DiscoveryError);
    expect((e as DiscoveryError).code).toBe('INVALID_INPUT');
    expect((e as DiscoveryError).retryable).toBe(false);
  });
});
