// 동시성: 정원 경쟁, 같은 멱등 키 동시 전송, 이벤트 버전 연속성.
// 요청은 PostgREST를 거쳐 서로 다른 DB 연결에서 동시에 실행된다.
import { createInviteResponse, createSessionResponse, errorCodeFromRpc } from '@now/contracts';
import { describe, expect, it } from 'vitest';
import { adminClient, sessionInput, signInAnon } from './helpers.ts';

describe('동시성', () => {
  it('정원 3명 세션에 6명이 동시에 들어오면 2명만 성공하고 4명은 SESSION_FULL', async () => {
    const owner = (await signInAnon()).db;
    const created = await owner.rpc('create_session', sessionInput({ p_max_members: 3 }));
    const sessionId = createSessionResponse.parse(created.data).sessionId;
    const { token } = createInviteResponse.parse((await owner.rpc('create_invite', { p_session_id: sessionId })).data);

    const joiners = await Promise.all(Array.from({ length: 6 }, () => signInAnon()));
    const results = await Promise.all(
      joiners.map((j, i) => j.db.rpc('join_session', { p_token: token, p_nickname: `참여${i}` })),
    );

    const ok = results.filter((r) => !r.error);
    const codes = results.filter((r) => r.error).map((r) => errorCodeFromRpc(r.error ?? {}));
    expect(ok).toHaveLength(2);
    expect(codes).toEqual(['SESSION_FULL', 'SESSION_FULL', 'SESSION_FULL', 'SESSION_FULL']);

    const admin = adminClient();
    const { count } = await admin
      .from('session_members')
      .select('id', { count: 'exact', head: true })
      .eq('session_id', sessionId)
      .neq('status', 'LEFT');
    expect(count).toBe(3);

    const ev = await admin.from('outing_events').select('version').eq('session_id', sessionId).order('version');
    expect(ev.data?.map((e) => e.version)).toEqual([1, 2]);
    const s = await admin.from('outing_sessions').select('version').eq('id', sessionId).single();
    expect(s.data?.version).toBe(2);
  });

  it('같은 멱등 키로 동시에 5번 보내도 세션은 하나만 생긴다', async () => {
    const { db, userId } = await signInAnon();
    const input = sessionInput();
    const results = await Promise.all(Array.from({ length: 5 }, () => db.rpc('create_session', input)));
    expect(results.every((r) => r.error === null)).toBe(true);
    const ids = new Set(results.map((r) => createSessionResponse.parse(r.data).sessionId));
    expect(ids.size).toBe(1);
    const { count } = await adminClient()
      .from('outing_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);
    expect(count).toBe(1);
  });

  it('같은 사람이 같은 링크로 동시에 3번 들어와도 참여 1건·이벤트 1건', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const created = await owner.rpc('create_session', sessionInput());
    const sessionId = createSessionResponse.parse(created.data).sessionId;
    const { token } = createInviteResponse.parse((await owner.rpc('create_invite', { p_session_id: sessionId })).data);

    const results = await Promise.all(
      Array.from({ length: 3 }, () => member.rpc('join_session', { p_token: token, p_nickname: '친구' })),
    );
    expect(results.every((r) => r.error === null)).toBe(true);
    const memberIds = new Set(results.map((r) => (r.data as { memberId: string }).memberId));
    expect(memberIds.size).toBe(1);

    const ev = await adminClient().from('outing_events').select('version').eq('session_id', sessionId);
    expect(ev.data).toHaveLength(1);
  });
});
