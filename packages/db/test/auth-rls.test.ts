// 익명 인증과 RLS·grant 경계. 실제 로컬 Supabase(GoTrue + PostgREST + Postgres 17)로 실행한다.
import { createInviteResponse, createSessionResponse } from '@now/contracts';
import { beforeAll, describe, expect, it } from 'vitest';
import { adminClient, anonClient, type Db, expectRpcError, sessionInput, signInAnon } from './helpers.ts';

describe('익명 인증', () => {
  it('회원가입 없이 로그인하면 authenticated 역할의 익명 사용자가 된다', async () => {
    const { db, isAnonymous } = await signInAnon();
    expect(isAnonymous).toBe(true);
    const { data } = await db.auth.getUser();
    expect(data.user?.role).toBe('authenticated');
    expect(data.user?.email ?? '').toBe('');
  });

  it('로그인하지 않은 anon 역할은 RPC를 부를 수 없다', async () => {
    const code = await expectRpcError(anonClient().rpc('create_session', sessionInput()));
    expect(code).toBe('RAW:42501');
  });

  it('로그인하지 않은 anon 역할은 테이블을 읽을 수 없다', async () => {
    const { error } = await anonClient().from('outing_sessions').select('id');
    expect(error?.code).toBe('42501');
  });
});

describe('RLS·grant', () => {
  let owner: Db;
  let member: Db;
  let outsider: Db;
  let sessionId: string;
  let ownerUserId: string;

  beforeAll(async () => {
    const o = await signInAnon();
    owner = o.db;
    ownerUserId = o.userId;
    member = (await signInAnon()).db;
    outsider = (await signInAnon()).db;

    const created = await owner.rpc('create_session', sessionInput());
    sessionId = createSessionResponse.parse(created.data).sessionId;
    const invite = createInviteResponse.parse((await owner.rpc('create_invite', { p_session_id: sessionId })).data);
    const joined = await member.rpc('join_session', { p_token: invite.token, p_nickname: '참여자' });
    expect(joined.error).toBeNull();
  });

  it('참여자는 세션·참여자 행을 읽는다', async () => {
    const s = await member.from('outing_sessions').select('id, status, version').eq('id', sessionId);
    expect(s.error).toBeNull();
    expect(s.data).toHaveLength(1);
    const m = await member.from('session_members').select('id, role, status, nickname').eq('session_id', sessionId);
    expect(m.data?.map((r) => r.role).sort()).toEqual(['MEMBER', 'OWNER']);
  });

  it('참여자가 아니면 행이 보이지 않는다(존재도 드러나지 않는다)', async () => {
    const results = [
      await outsider.from('outing_sessions').select('id').eq('id', sessionId),
      await outsider.from('session_members').select('id').eq('session_id', sessionId),
      await outsider.from('outing_events').select('id').eq('session_id', sessionId),
    ];
    for (const r of results) {
      expect(r.error).toBeNull();
      expect(r.data).toEqual([]);
    }
  });

  it('다른 사용자의 auth ID 컬럼은 참여자도 읽지 못한다', async () => {
    expect((await member.from('session_members').select('user_id')).error?.code).toBe('42501');
    expect((await member.from('outing_sessions').select('owner_id')).error?.code).toBe('42501');
    expect((await member.from('outing_events').select('actor_id')).error?.code).toBe('42501');
  });

  it('초대 해시·멱등 키 테이블은 누구도 읽지 못한다', async () => {
    expect((await owner.from('session_invites').select('id')).error?.code).toBe('42501');
    expect((await owner.from('idempotency_keys').select('key')).error?.code).toBe('42501');
  });

  it('테이블 직접 쓰기는 거부된다(쓰기는 RPC만)', async () => {
    const ins = await owner.from('session_members').insert({
      session_id: sessionId,
      user_id: ownerUserId,
      role: 'MEMBER',
      nickname: 'x',
    });
    expect(ins.error?.code).toBe('42501');
    const upd = await owner.from('outing_sessions').update({ status: 'COMPLETED', version: 99 }).eq('id', sessionId);
    expect(upd.error?.code).toBe('42501');
    const del = await owner.from('outing_events').delete().eq('session_id', sessionId);
    expect(del.error?.code).toBe('42501');

    const { data } = await adminClient().from('outing_sessions').select('status, version').eq('id', sessionId).single();
    expect(data).toEqual({ status: 'WAITING', version: 1 });
  });

  it('프로필은 본인 것만 읽고 표시 이름만 고친다', async () => {
    const mine = await owner.from('profiles').select('id, nickname');
    expect(mine.data).toEqual([{ id: ownerUserId, nickname: '방장' }]);

    const other = await member.from('profiles').update({ nickname: '바꿈' }).eq('id', ownerUserId).select('id');
    expect(other.error).toBeNull();
    expect(other.data).toEqual([]);

    const own = await owner.from('profiles').update({ nickname: '새이름' }).eq('id', ownerUserId).select('nickname');
    expect(own.data).toEqual([{ nickname: '새이름' }]);

    const created = await owner.from('profiles').update({ created_at: '2000-01-01T00:00:00Z' }).eq('id', ownerUserId);
    expect(created.error?.code).toBe('42501');
  });

  it('내부 함수 스키마는 RPC로 부를 수 없다', async () => {
    const r = await owner.schema('private' as 'public').rpc('append_event' as 'create_invite', {} as never);
    expect(r.error).not.toBeNull();
  });
});
