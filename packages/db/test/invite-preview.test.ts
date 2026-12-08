// T08 초대 미리보기·내 외출방 목록(ADR-030). 실제 로컬 Supabase로 실행한다.
import {
  createInviteResponse,
  createSessionResponse,
  invitePreviewResponse,
  joinSessionResponse,
  mySessionsResponse,
} from '@now/contracts';
import { describe, expect, it } from 'vitest';
import { adminClient, anonClient, type Db, expectRpcError, hoursFromNow, sessionInput, signInAnon } from './helpers.ts';

async function newSession(db: Db, over: Parameters<typeof sessionInput>[0] = {}) {
  const r = await db.rpc('create_session', sessionInput(over));
  if (r.error) throw new Error(r.error.message);
  return createSessionResponse.parse(r.data).sessionId;
}

async function invite(db: Db, sessionId: string) {
  const r = await db.rpc('create_invite', { p_session_id: sessionId });
  if (r.error) throw new Error(r.error.message);
  return createInviteResponse.parse(r.data).token;
}

async function preview(db: Db, token: string) {
  const r = await db.rpc('preview_invite', { p_token: token });
  if (r.error) throw new Error(r.error.message);
  return invitePreviewResponse.parse(r.data);
}

async function join(db: Db, token: string, nickname: string) {
  const r = await db.rpc('join_session', { p_token: token, p_nickname: nickname });
  if (r.error) throw new Error(r.error.message);
  return joinSessionResponse.parse(r.data);
}

async function mine(db: Db) {
  const r = await db.rpc('list_my_sessions');
  if (r.error) throw new Error(r.error.message);
  return mySessionsResponse.parse(r.data).items;
}

describe('초대 미리보기', () => {
  it('OPEN: 방장 이름·시간·인원만 주고 위치·참여자 이름·세션 ID는 주지 않는다', async () => {
    const owner = (await signInAnon()).db;
    const guest = (await signInAnon()).db;
    const id = await newSession(owner, { p_nickname: '지수', p_max_members: 3 });
    const token = await invite(owner, id);

    const p = await preview(guest, token);
    expect(p).toMatchObject({ status: 'OPEN', ownerNickname: '지수', memberCount: 1, maxMembers: 3 });
    const raw = JSON.stringify((await guest.rpc('preview_invite', { p_token: token })).data);
    expect(raw).not.toContain(id);
    expect(raw).not.toMatch(/latitude|longitude|origin|nickname"\s*:\s*\[/);
  });

  it('미리보기는 아무것도 바꾸지 않는다(버전·참여자 그대로)', async () => {
    const owner = (await signInAnon()).db;
    const guest = (await signInAnon()).db;
    const id = await newSession(owner);
    const token = await invite(owner, id);
    await preview(guest, token);
    await preview(guest, token);
    const s = await adminClient().from('outing_sessions').select('version, status').eq('id', id).single();
    expect(s.data).toEqual({ version: 0, status: 'CREATED' });
    const m = await adminClient().from('session_members').select('id').eq('session_id', id);
    expect(m.data).toHaveLength(1);
  });

  it('MEMBER: 이미 참여한 사람(방장 포함)은 세션 ID를 받아 이름 없이 다시 들어간다', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const id = await newSession(owner);
    const token = await invite(owner, id);
    await join(member, token, '친구');
    expect(await preview(member, token)).toEqual({ status: 'MEMBER', sessionId: id });
    expect(await preview(owner, token)).toEqual({ status: 'MEMBER', sessionId: id });
  });

  it('FULL: 정원이 차면 인원만 알린다', async () => {
    const owner = (await signInAnon()).db;
    const a = (await signInAnon()).db;
    const late = (await signInAnon()).db;
    const id = await newSession(owner, { p_max_members: 2 });
    const token = await invite(owner, id);
    await join(a, token, 'a');
    expect(await preview(late, token)).toEqual({ status: 'FULL', memberCount: 2, maxMembers: 2 });
    expect(await expectRpcError(late.rpc('join_session', { p_token: token, p_nickname: 'late' }))).toBe('SESSION_FULL');
  });

  it('EXPIRED: 링크만 만료되면 EXPIRED, 외출이 취소·만료되면 CLOSED', async () => {
    const owner = (await signInAnon()).db;
    const guest = (await signInAnon()).db;
    const id = await newSession(owner);
    const token = await invite(owner, id);
    await adminClient()
      .from('session_invites')
      .update({ expires_at: hoursFromNow(-1) })
      .eq('session_id', id);
    expect(await preview(guest, token)).toEqual({ status: 'EXPIRED' });

    const id2 = await newSession(owner);
    const token2 = await invite(owner, id2);
    const r = await owner.rpc('cancel_session', { p_session_id: id2, p_expected_version: 0 });
    expect(r.error).toBeNull();
    expect(await preview(guest, token2)).toEqual({ status: 'CLOSED' });

    const id3 = await newSession(owner);
    const token3 = await invite(owner, id3);
    await adminClient()
      .from('outing_sessions')
      .update({ starts_at: hoursFromNow(-30), ends_at: hoursFromNow(-27), expires_at: hoursFromNow(-3) })
      .eq('id', id3);
    expect(await preview(guest, token3)).toEqual({ status: 'CLOSED' });
  });

  it('STARTED: 코스를 정한 뒤에는 새 참여를 받지 않는다', async () => {
    const owner = (await signInAnon()).db;
    const guest = (await signInAnon()).db;
    const id = await newSession(owner);
    const token = await invite(owner, id);
    await adminClient().from('outing_sessions').update({ status: 'PLANNED' }).eq('id', id);
    expect(await preview(guest, token)).toEqual({ status: 'STARTED' });
  });

  it('형식이 틀리거나 없는 토큰은 NOT_FOUND, 로그인하지 않으면 호출할 수 없다', async () => {
    const { db } = await signInAnon();
    expect(await expectRpcError(db.rpc('preview_invite', { p_token: '<script>' }))).toBe('NOT_FOUND');
    expect(await expectRpcError(db.rpc('preview_invite', { p_token: 'A'.repeat(43) }))).toBe('NOT_FOUND');
    const r = await anonClient().rpc('preview_invite', { p_token: 'A'.repeat(43) });
    expect(r.error?.code).toBe('42501');
  });
});

describe('내 외출방 목록', () => {
  it('참여 중인 진행 중 방만, 끝나는 시각 순으로', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const later = await newSession(owner, { p_ends_at: hoursFromNow(6) });
    const sooner = await newSession(owner, { p_ends_at: hoursFromNow(3) });
    const cancelled = await newSession(owner);
    await owner.rpc('cancel_session', { p_session_id: cancelled, p_expected_version: 0 });

    const items = await mine(owner);
    expect(items.map((i) => i.sessionId)).toEqual([sooner, later]);
    expect(items[0]).toMatchObject({ role: 'OWNER', memberCount: 1, state: 'CREATED' });

    // 참여자는 참여한 방만 본다. 나가면 목록에서 빠진다
    expect(await mine(member)).toEqual([]);
    const token = await invite(owner, later);
    await join(member, token, '친구');
    const mem = await mine(member);
    expect(mem).toHaveLength(1);
    expect(mem[0]).toMatchObject({ sessionId: later, role: 'MEMBER', memberCount: 2, state: 'WAITING' });
    const snap = await member.rpc('get_session_snapshot', { p_session_id: later });
    const version = (snap.data as { version: number }).version;
    await member.rpc('leave_session', { p_session_id: later, p_expected_version: version });
    expect(await mine(member)).toEqual([]);
  });

  it('만료 시각이 지난 방은 빠진다', async () => {
    const owner = (await signInAnon()).db;
    const id = await newSession(owner);
    await adminClient()
      .from('outing_sessions')
      .update({ starts_at: hoursFromNow(-30), ends_at: hoursFromNow(-27), expires_at: hoursFromNow(-3) })
      .eq('id', id);
    expect(await mine(owner)).toEqual([]);
  });
});
