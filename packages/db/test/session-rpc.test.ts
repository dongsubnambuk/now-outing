// 세션 RPC 동작: 생성·검증·멱등, 초대 저장 방식, 참여·재입장, 이탈, 취소, 만료.
import { createHash } from 'node:crypto';
import {
  createInviteResponse,
  createSessionResponse,
  joinSessionResponse,
  realtimeEventSchema,
  sessionSnapshot,
  sessionVersionResponse,
} from '@now/contracts';
import { describe, expect, it } from 'vitest';
import { adminClient, type Db, expectRpcError, hoursFromNow, idemKey, sessionInput, signInAnon } from './helpers.ts';

async function newSession(db: Db, over: Parameters<typeof sessionInput>[0] = {}) {
  const r = await db.rpc('create_session', sessionInput(over));
  if (r.error) throw new Error(r.error.message);
  return createSessionResponse.parse(r.data).sessionId;
}

async function invite(db: Db, sessionId: string) {
  const r = await db.rpc('create_invite', { p_session_id: sessionId });
  if (r.error) throw new Error(r.error.message);
  return createInviteResponse.parse(r.data);
}

async function snapshot(db: Db, sessionId: string) {
  const r = await db.rpc('get_session_snapshot', { p_session_id: sessionId });
  if (r.error) throw new Error(r.error.message);
  return sessionSnapshot.parse(r.data);
}

describe('세션 생성', () => {
  it('방장이 첫 참여자가 되고 snapshot 계약을 만족한다', async () => {
    const { db } = await signInAnon();
    const id = await newSession(db);
    const s = await snapshot(db, id);
    expect(s.state).toBe('CREATED');
    expect(s.version).toBe(0);
    expect(s.me.role).toBe('OWNER');
    expect(s.members).toEqual([{ memberId: s.me.memberId, nickname: '방장', role: 'OWNER', status: 'JOINED' }]);
    expect(s.origin).toEqual({ latitude: 35.5384, longitude: 129.3114 });
    expect(s.destination).toBeNull();
    expect(s.budgetPerPerson).toBe(30000);
    // 외출 종료 24시간 뒤 만료
    expect(Date.parse(s.expiresAt) - Date.parse(s.endsAt)).toBe(24 * 3_600_000);
  });

  it('FIXED 종료는 도착지를 저장한다', async () => {
    const { db } = await signInAnon();
    const id = await newSession(db, {
      p_finish_type: 'FIXED',
      p_destination_lat: 35.5,
      p_destination_lng: 129.4,
      p_max_members: 1,
    });
    expect((await snapshot(db, id)).destination).toEqual({ latitude: 35.5, longitude: 129.4 });
  });

  it('같은 멱등 키 재전송은 같은 세션을 돌려준다', async () => {
    const { db, userId } = await signInAnon();
    const input = sessionInput();
    const a = await db.rpc('create_session', input);
    const b = await db.rpc('create_session', input);
    expect(b.data).toEqual(a.data);
    const changed = await expectRpcError(db.rpc('create_session', { ...input, p_max_members: 2 }));
    expect(changed).toBe('INVALID_INPUT');
    const { count } = await adminClient()
      .from('outing_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);
    expect(count).toBe(1);
  });

  it.each([
    ['종료가 시작보다 앞', { p_starts_at: hoursFromNow(3), p_ends_at: hoursFromNow(2) }],
    ['이미 끝난 시간', { p_starts_at: hoursFromNow(-5), p_ends_at: hoursFromNow(-1) }],
    ['24시간 초과', { p_starts_at: hoursFromNow(1), p_ends_at: hoursFromNow(26) }],
    ['FIXED인데 도착지 없음', { p_finish_type: 'FIXED' }],
    ['RETURN인데 도착지 있음', { p_destination_lat: 35.5, p_destination_lng: 129.4 }],
    ['정원 7명', { p_max_members: 7 }],
    ['정원 0명', { p_max_members: 0 }],
    ['음수 예산', { p_budget_per_person: -1 }],
    ['위도 범위 밖', { p_origin_lat: 129.3 }],
    ['모르는 교통수단', { p_transport_mode: 'BIKE' }],
    ['빈 이름', { p_nickname: '   ' }],
    ['21자 이름', { p_nickname: '가'.repeat(21) }],
    ['제어 문자 이름', { p_nickname: 'a\u0007b' }],
    ['짧은 멱등 키', { p_idempotency_key: 'short' }],
  ])('입력 검증: %s → INVALID_INPUT', async (_name, over) => {
    const { db } = await signInAnon();
    expect(await expectRpcError(db.rpc('create_session', sessionInput(over)))).toBe('INVALID_INPUT');
  });

  it('1시간에 11번째 생성은 RATE_LIMITED', async () => {
    const { db } = await signInAnon();
    for (let i = 0; i < 10; i++) await newSession(db, { p_max_members: 1 });
    expect(await expectRpcError(db.rpc('create_session', sessionInput()))).toBe('RATE_LIMITED');
  });
});

describe('초대', () => {
  it('원문 토큰은 저장하지 않고 sha256만 남긴다', async () => {
    const { db } = await signInAnon();
    const id = await newSession(db);
    const inv = await invite(db, id);
    const { data } = await adminClient().from('session_invites').select('*').eq('session_id', id);
    expect(data).toHaveLength(1);
    const row = data?.[0] as Record<string, unknown>;
    expect(JSON.stringify(row)).not.toContain(inv.token);
    const expected = `\\x${createHash('sha256').update(inv.token).digest('hex')}`;
    expect(row.token_hash).toBe(expected);
  });

  it('발급은 방장만. 참여자는 FORBIDDEN, 외부인은 NOT_FOUND', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const outsider = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);
    await member.rpc('join_session', { p_token: inv.token, p_nickname: '친구' });
    expect(await expectRpcError(member.rpc('create_invite', { p_session_id: id }))).toBe('FORBIDDEN');
    expect(await expectRpcError(outsider.rpc('create_invite', { p_session_id: id }))).toBe('NOT_FOUND');
  });

  it('혼자 외출(정원 1)은 초대할 수 없다', async () => {
    const { db } = await signInAnon();
    const id = await newSession(db, { p_max_members: 1 });
    expect(await expectRpcError(db.rpc('create_invite', { p_session_id: id }))).toBe('INVALID_STATE');
  });
});

describe('참여·재입장', () => {
  it('참여하면 버전이 오르고 MEMBER_JOINED 이벤트가 계약을 만족한다', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);

    const joined = joinSessionResponse.parse(
      (await member.rpc('join_session', { p_token: inv.token, p_nickname: '친구' })).data,
    );
    expect(joined).toMatchObject({ sessionId: id, version: 1, rejoined: false });

    const s = await snapshot(member, id);
    expect(s.state).toBe('WAITING');
    expect(s.members.map((m) => m.nickname)).toEqual(['방장', '친구']);
    expect(JSON.stringify(s)).not.toMatch(/user_?id/i);

    const ev = await owner.from('outing_events').select('id, session_id, version, event_type, payload, created_at');
    expect(ev.data).toHaveLength(1);
    const row = ev.data?.[0];
    const parsed = realtimeEventSchema.parse({
      eventId: row?.id,
      sessionId: row?.session_id,
      version: row?.version,
      type: row?.event_type,
      occurredAt: new Date(row?.created_at ?? '').toISOString(),
      payload: row?.payload,
    });
    expect(parsed).toMatchObject({ type: 'MEMBER_JOINED', payload: { memberId: joined.memberId, status: 'JOINED' } });
  });

  it('같은 사람이 다시 들어오면 멱등(버전 그대로)', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);
    const a = joinSessionResponse.parse(
      (await member.rpc('join_session', { p_token: inv.token, p_nickname: 'a' })).data,
    );
    const b = joinSessionResponse.parse(
      (await member.rpc('join_session', { p_token: inv.token, p_nickname: 'a' })).data,
    );
    expect(b).toEqual({ ...a, rejoined: true });
    // 방장이 자기 링크를 눌러도 멱등
    const o = joinSessionResponse.parse(
      (await owner.rpc('join_session', { p_token: inv.token, p_nickname: '방장' })).data,
    );
    expect(o.rejoined).toBe(true);
    expect((await snapshot(owner, id)).version).toBe(1);
  });

  it('형식이 틀리거나 없는 토큰은 NOT_FOUND', async () => {
    const { db } = await signInAnon();
    expect(await expectRpcError(db.rpc('join_session', { p_token: '<script>', p_nickname: 'a' }))).toBe('NOT_FOUND');
    expect(await expectRpcError(db.rpc('join_session', { p_token: 'A'.repeat(43), p_nickname: 'a' }))).toBe(
      'NOT_FOUND',
    );
  });

  it('만료된 초대는 INVITE_EXPIRED. 이미 참여한 사람은 그래도 재입장된다', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const late = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);
    await member.rpc('join_session', { p_token: inv.token, p_nickname: '친구' });
    await adminClient()
      .from('session_invites')
      .update({ expires_at: hoursFromNow(-1) })
      .eq('session_id', id);

    expect(await expectRpcError(late.rpc('join_session', { p_token: inv.token, p_nickname: '늦음' }))).toBe(
      'INVITE_EXPIRED',
    );
    const again = await member.rpc('join_session', { p_token: inv.token, p_nickname: '친구' });
    expect(joinSessionResponse.parse(again.data).rejoined).toBe(true);
  });
});

describe('이탈·취소·만료', () => {
  it('이탈: 오래된 버전은 VERSION_CONFLICT, 이탈 뒤에는 읽기 권한이 사라진다', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);
    await member.rpc('join_session', { p_token: inv.token, p_nickname: '친구' });

    expect(await expectRpcError(member.rpc('leave_session', { p_session_id: id, p_expected_version: 0 }))).toBe(
      'VERSION_CONFLICT',
    );
    const left = sessionVersionResponse.parse(
      (await member.rpc('leave_session', { p_session_id: id, p_expected_version: 1 })).data,
    );
    expect(left.version).toBe(2);

    expect(await expectRpcError(member.rpc('get_session_snapshot', { p_session_id: id }))).toBe('NOT_FOUND');
    expect((await member.from('outing_sessions').select('id').eq('id', id)).data).toEqual([]);
    expect((await snapshot(owner, id)).members).toHaveLength(1);

    // 나갔던 사람은 계획 확정 전이면 다시 들어올 수 있다(새 참여로 처리)
    const back = joinSessionResponse.parse(
      (await member.rpc('join_session', { p_token: inv.token, p_nickname: '다시' })).data,
    );
    expect(back).toMatchObject({ rejoined: false, version: 3 });
  });

  it('방장은 이탈할 수 없고 취소해야 한다', async () => {
    const { db } = await signInAnon();
    const id = await newSession(db);
    expect(await expectRpcError(db.rpc('leave_session', { p_session_id: id, p_expected_version: 0 }))).toBe(
      'INVALID_STATE',
    );
  });

  it('취소: 방장만, 버전 확인, 초대 철회, 이후 변경 불가', async () => {
    const owner = (await signInAnon()).db;
    const member = (await signInAnon()).db;
    const late = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);
    await member.rpc('join_session', { p_token: inv.token, p_nickname: '친구' });

    expect(await expectRpcError(member.rpc('cancel_session', { p_session_id: id, p_expected_version: 1 }))).toBe(
      'FORBIDDEN',
    );
    expect(await expectRpcError(owner.rpc('cancel_session', { p_session_id: id, p_expected_version: 0 }))).toBe(
      'VERSION_CONFLICT',
    );
    const r = sessionVersionResponse.parse(
      (await owner.rpc('cancel_session', { p_session_id: id, p_expected_version: 1 })).data,
    );
    expect(r.version).toBe(2);
    expect((await snapshot(member, id)).state).toBe('CANCELLED');

    expect(await expectRpcError(late.rpc('join_session', { p_token: inv.token, p_nickname: '늦음' }))).toBe(
      'INVITE_EXPIRED',
    );
    expect(await expectRpcError(owner.rpc('create_invite', { p_session_id: id }))).toBe('INVALID_STATE');
    expect(await expectRpcError(owner.rpc('cancel_session', { p_session_id: id, p_expected_version: 2 }))).toBe(
      'INVALID_STATE',
    );
    expect(await expectRpcError(member.rpc('leave_session', { p_session_id: id, p_expected_version: 2 }))).toBe(
      'INVALID_STATE',
    );

    const ev = await owner.from('outing_events').select('version, event_type').eq('session_id', id).order('version');
    expect(ev.data).toEqual([
      { version: 1, event_type: 'MEMBER_JOINED' },
      { version: 2, event_type: 'SESSION_CANCELLED' },
    ]);
  });

  it('만료 시각이 지나면 EXPIRED로 보고 새 참여를 막는다', async () => {
    const owner = (await signInAnon()).db;
    const late = (await signInAnon()).db;
    const id = await newSession(owner);
    const inv = await invite(owner, id);
    await adminClient()
      .from('outing_sessions')
      .update({ starts_at: hoursFromNow(-30), ends_at: hoursFromNow(-27), expires_at: hoursFromNow(-3) })
      .eq('id', id);

    expect((await snapshot(owner, id)).state).toBe('EXPIRED');
    expect(await expectRpcError(late.rpc('join_session', { p_token: inv.token, p_nickname: '늦음' }))).toBe(
      'INVALID_STATE',
    );
    expect(await expectRpcError(owner.rpc('create_invite', { p_session_id: id }))).toBe('INVALID_STATE');
  });

  it('잘못된 멱등 키로는 아무 것도 만들지 않는다', async () => {
    const { db, userId } = await signInAnon();
    await expectRpcError(db.rpc('create_session', sessionInput({ p_idempotency_key: 'bad key!' })));
    const { count } = await adminClient()
      .from('outing_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('owner_id', userId);
    expect(count).toBe(0);
    expect(idemKey()).toMatch(/^[A-Za-z0-9_-]{8,128}$/);
  });
});
