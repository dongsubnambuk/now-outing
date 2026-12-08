// 외출방 데이터 계층 단위 테스트(T08). 네트워크는 쓰지 않는다(가짜 Supabase 객체). 실DB 확인은 test-int·e2e.
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  type CreateOutingInput,
  createOuting,
  getSnapshot,
  idempotencyKeys,
  joinOuting,
  newIdempotencyKey,
  OutingError,
  previewInvite,
} from '../src/features/outing/api.ts';
import { forgetInvite, inviteUrl, recallInvite, rememberInvite } from '../src/features/outing/invite.ts';

const SID = '11111111-1111-4111-8111-111111111111';
const MID = '22222222-2222-4222-8222-222222222222';

function fake(rpcResult: unknown) {
  const rpc = vi.fn(async () => rpcResult);
  const sb = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session: { access_token: 't' } } })),
      signInAnonymously: vi.fn(async () => ({ error: null })),
    },
    rpc,
  };
  return { sb: sb as unknown as SupabaseClient, rpc };
}

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return e instanceof OutingError ? { code: e.code, retryable: e.retryable } : { code: 'OTHER' };
  }
  return { code: 'NONE' };
}

const INPUT: CreateOutingInput = {
  origin: { lat: 37.555, lng: 126.917 },
  startsAt: new Date('2026-12-08T09:20:00Z'),
  endsAt: new Date('2026-12-08T12:00:00Z'),
  transportMode: 'TRANSIT',
  finishType: 'RETURN_TO_ORIGIN',
  maxMembers: 4,
  nickname: '민지',
  budgetPerPerson: 30_000,
};

describe('RPC 호출과 오류 매핑', () => {
  it('외출방 만들기는 UTC ISO 시각과 멱등 키를 보낸다', async () => {
    const { sb, rpc } = fake({ data: { sessionId: SID, version: 0 }, error: null, status: 200 });
    await expect(createOuting(sb, INPUT, 'key_12345678')).resolves.toEqual({ sessionId: SID, version: 0 });
    expect(rpc).toHaveBeenCalledWith('create_session', {
      p_origin_lat: 37.555,
      p_origin_lng: 126.917,
      p_finish_type: 'RETURN_TO_ORIGIN',
      p_starts_at: '2026-12-08T09:20:00.000Z',
      p_ends_at: '2026-12-08T12:00:00.000Z',
      p_transport_mode: 'TRANSIT',
      p_max_members: 4,
      p_nickname: '민지',
      p_idempotency_key: 'key_12345678',
      p_budget_per_person: 30_000,
    });
  });

  it('DB 오류 코드(PTxxx)를 그대로 쓰고 재시도하지 않는다', async () => {
    for (const code of ['SESSION_FULL', 'INVITE_EXPIRED', 'NOT_FOUND', 'VERSION_CONFLICT'] as const) {
      const { sb } = fake({ data: null, error: { code: 'PT409', message: code }, status: 400 });
      expect(await codeOf(joinOuting(sb, 'x'.repeat(43), '민지'))).toEqual({ code, retryable: false });
    }
  });

  it('네트워크 실패만 재시도 대상이다', async () => {
    const { sb } = fake({ data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 });
    expect(await codeOf(getSnapshot(sb, SID))).toEqual({ code: 'NETWORK', retryable: true });
    const thrown = { sb: fake(null).sb };
    (thrown.sb as unknown as { rpc: unknown }).rpc = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    expect(await codeOf(getSnapshot(thrown.sb, SID))).toEqual({ code: 'NETWORK', retryable: true });
  });

  it('권한 거부(42501)는 UNAUTHENTICATED, 알 수 없는 DB 오류는 SERVER(원문을 넘기지 않는다)', async () => {
    const denied = fake({ data: null, error: { code: '42501', message: 'permission denied' }, status: 403 });
    expect((await codeOf(getSnapshot(denied.sb, SID))).code).toBe('UNAUTHENTICATED');
    const odd = fake({ data: null, error: { code: '42P01', message: 'relation x' }, status: 404 });
    const e = await getSnapshot(odd.sb, SID).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(OutingError);
    expect((e as OutingError).code).toBe('SERVER');
    expect((e as OutingError).message).not.toContain('relation');
  });

  it('계약에 맞지 않는 응답은 INVALID_RESPONSE(위치가 섞인 미리보기 포함)', async () => {
    const leak = fake({
      data: { status: 'EXPIRED', origin: { lat: 37.5, lng: 127 } },
      error: null,
      status: 200,
    });
    expect((await codeOf(previewInvite(leak.sb, 'x'.repeat(43)))).code).toBe('INVALID_RESPONSE');
    const ok = fake({ data: { status: 'MEMBER', sessionId: SID }, error: null, status: 200 });
    await expect(previewInvite(ok.sb, 'x'.repeat(43))).resolves.toEqual({ status: 'MEMBER', sessionId: SID });
  });

  it('연결 설정이 없으면 NOT_CONFIGURED', async () => {
    expect((await codeOf(getSnapshot(null, SID))).code).toBe('NOT_CONFIGURED');
  });

  it('참여 응답을 검증한다', async () => {
    const { sb } = fake({ data: { sessionId: SID, memberId: MID, version: 2, rejoined: true }, error: null });
    await expect(joinOuting(sb, 'x'.repeat(43), '민지')).resolves.toMatchObject({ rejoined: true });
  });
});

describe('멱등 키', () => {
  it('DB 형식(base64url 8~128자)을 만족하고 매번 다르다', () => {
    const a = newIdempotencyKey();
    expect(a).toMatch(/^[A-Za-z0-9_-]{8,128}$/);
    expect(a).not.toBe(newIdempotencyKey());
  });

  it('같은 내용이면 같은 키, 내용이 바뀌면 새 키', () => {
    let n = 0;
    const keys = idempotencyKeys(() => `key_${++n}_padding`);
    const a = keys(INPUT, { startIsNow: false });
    expect(keys({ ...INPUT }, { startIsNow: false }).key).toBe(a.key);
    expect(keys({ ...INPUT, maxMembers: 3 }, { startIsNow: false }).key).not.toBe(a.key);
  });

  it("'지금 시작'은 다시 눌러도 처음 보낸 시작 시각과 키를 쓴다", () => {
    const keys = idempotencyKeys();
    const first = keys(INPUT, { startIsNow: true });
    const later = keys({ ...INPUT, startsAt: new Date('2026-12-08T09:21:30Z') }, { startIsNow: true });
    expect(later.key).toBe(first.key);
    expect(later.input.startsAt.toISOString()).toBe('2026-12-08T09:20:00.000Z');
  });
});

describe('초대 링크 메모리', () => {
  it('만료 전까지만 기억하고 URL은 /j/<token>', () => {
    const token = 'a'.repeat(43);
    rememberInvite(SID, { token, expiresAt: '2026-12-09T09:00:00Z' });
    expect(recallInvite(SID, Date.parse('2026-12-08T09:00:00Z'))?.token).toBe(token);
    expect(recallInvite(SID, Date.parse('2026-12-09T09:00:00Z'))).toBeNull();
    forgetInvite(SID);
    expect(recallInvite(SID, 0)).toBeNull();
    expect(inviteUrl(token, 'https://now.example')).toBe(`https://now.example/j/${token}`);
  });
});
