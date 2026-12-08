// T08 웹 외출방 데이터 계층 ↔ 실제 로컬 Supabase. 브라우저 코드(features/outing/api.ts)를 그대로 부른다.
// 두 익명 사용자(방장·친구)가 만들기 → 초대 → 미리보기 → 참여 → 재입장 → 나가기 → 취소를 실제 RPC로 거친다.
import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { adminClient, anonClient } from '../../../packages/db/test/helpers.ts';
import {
  type CreateOutingInput,
  cancelOuting,
  createInvite,
  createOuting,
  getSnapshot,
  idempotencyKeys,
  joinOuting,
  leaveOuting,
  listMySessions,
  OutingError,
  previewInvite,
} from '../src/features/outing/api.ts';

const admin = adminClient();
/** 웹과 같은 방식: 세션이 없으면 ensureSession이 익명 로그인한다 */
const browser = () => anonClient() as unknown as SupabaseClient;

function input(over: Partial<CreateOutingInput> = {}): CreateOutingInput {
  const now = Date.now();
  return {
    origin: { lat: 37.556, lng: 126.923 },
    startsAt: new Date(now),
    endsAt: new Date(now + 3 * 3_600_000),
    transportMode: 'TRANSIT',
    finishType: 'RETURN_TO_ORIGIN',
    maxMembers: 3,
    nickname: '민지',
    budgetPerPerson: 30_000,
    ...over,
  };
}

async function codeOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return e instanceof OutingError ? e.code : `OTHER:${String(e)}`;
  }
  return 'NONE';
}

describe('외출방 흐름 ↔ 로컬 스택', () => {
  it('만들기 → 초대 → 미리보기 → 참여 → 재입장 → 나가기 → 취소', async () => {
    const owner = browser();
    const friend = browser();
    const keys = idempotencyKeys();

    const first = input();
    const prepared = keys(first, { startIsNow: true });
    const created = await createOuting(owner, prepared.input, prepared.key);
    // 응답을 못 받은 것처럼 다시 눌러도(시작 '지금'은 그 순간 시각) 같은 키·같은 요청 → 외출방은 하나
    const again = keys({ ...first, startsAt: new Date(Date.now() + 5_000) }, { startIsNow: true });
    expect(again.key).toBe(prepared.key);
    await expect(createOuting(owner, again.input, again.key)).resolves.toEqual(created);

    const inv = await createInvite(owner, created.sessionId);
    expect(inv.token).toHaveLength(43);

    const preview = await previewInvite(friend, inv.token);
    expect(preview).toMatchObject({ status: 'OPEN', ownerNickname: '민지', memberCount: 1, maxMembers: 3 });
    expect(JSON.stringify(preview)).not.toContain(created.sessionId);

    const joined = await joinOuting(friend, inv.token, '민호');
    expect(joined).toMatchObject({ sessionId: created.sessionId, rejoined: false });
    await expect(previewInvite(friend, inv.token)).resolves.toEqual({
      status: 'MEMBER',
      sessionId: created.sessionId,
    });
    const rejoin = await joinOuting(friend, inv.token, '민호');
    expect(rejoin).toMatchObject({ rejoined: true, version: joined.version });

    const snap = await getSnapshot(owner, created.sessionId);
    expect(snap.members.map((m) => [m.nickname, m.role])).toEqual([
      ['민지', 'OWNER'],
      ['민호', 'MEMBER'],
    ]);
    expect((await listMySessions(friend)).items.map((i) => i.sessionId)).toContain(created.sessionId);

    // 오래된 버전으로 나가기 → VERSION_CONFLICT, 최신 버전으로 다시 → 성공
    expect(await codeOf(leaveOuting(friend, created.sessionId, 0))).toBe('VERSION_CONFLICT');
    await leaveOuting(friend, created.sessionId, snap.version);
    expect(await codeOf(getSnapshot(friend, created.sessionId))).toBe('NOT_FOUND');
    expect((await listMySessions(friend)).items.map((i) => i.sessionId)).not.toContain(created.sessionId);

    const latest = await getSnapshot(owner, created.sessionId);
    await cancelOuting(owner, created.sessionId, latest.version);
    expect((await getSnapshot(owner, created.sessionId)).state).toBe('CANCELLED');
    await expect(previewInvite(friend, inv.token)).resolves.toEqual({ status: 'CLOSED' });
    expect(await codeOf(joinOuting(friend, inv.token, '민호'))).not.toBe('NONE');
  });

  it('정원이 차면 미리보기 FULL, 참여 SESSION_FULL', async () => {
    const owner = browser();
    const keys = idempotencyKeys();
    const p = keys(input({ maxMembers: 2 }), { startIsNow: true });
    const { sessionId } = await createOuting(owner, p.input, p.key);
    const { token } = await createInvite(owner, sessionId);
    await joinOuting(browser(), token, '민호');
    const late = browser();
    await expect(previewInvite(late, token)).resolves.toEqual({ status: 'FULL', memberCount: 2, maxMembers: 2 });
    expect(await codeOf(joinOuting(late, token, '서연'))).toBe('SESSION_FULL');
  });

  it('만료된 링크는 미리보기 EXPIRED, 참여 INVITE_EXPIRED', async () => {
    const owner = browser();
    const keys = idempotencyKeys();
    const p = keys(input(), { startIsNow: true });
    const { sessionId } = await createOuting(owner, p.input, p.key);
    const { token } = await createInvite(owner, sessionId);
    const { error } = await admin
      .from('session_invites')
      .update({ expires_at: new Date(Date.now() - 1000).toISOString() })
      .eq('session_id', sessionId);
    expect(error).toBeNull();
    const guest = browser();
    await expect(previewInvite(guest, token)).resolves.toEqual({ status: 'EXPIRED' });
    expect(await codeOf(joinOuting(guest, token, '민호'))).toBe('INVITE_EXPIRED');
  });

  it('혼자 가는 외출방은 초대 링크를 만들 수 없다', async () => {
    const owner = browser();
    const keys = idempotencyKeys();
    const p = keys(input({ maxMembers: 1 }), { startIsNow: true });
    const { sessionId } = await createOuting(owner, p.input, p.key);
    expect(await codeOf(createInvite(owner, sessionId))).toBe('INVALID_STATE');
  });

  it('남의 외출방 스냅샷은 NOT_FOUND, 모르는 토큰은 NOT_FOUND', async () => {
    const owner = browser();
    const keys = idempotencyKeys();
    const p = keys(input(), { startIsNow: true });
    const { sessionId } = await createOuting(owner, p.input, p.key);
    const stranger = browser();
    expect(await codeOf(getSnapshot(stranger, sessionId))).toBe('NOT_FOUND');
    expect(await codeOf(previewInvite(stranger, 'A'.repeat(43)))).toBe('NOT_FOUND');
  });
});
