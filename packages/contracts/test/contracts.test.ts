import { describe, expect, it } from 'vitest';
import {
  apiErrorSchema,
  createInviteResponse,
  decideEvent,
  ERROR_STATUS,
  errorCodeFromRpc,
  invitePreviewResponse,
  isRetryable,
  krw,
  latLng,
  mySessionsResponse,
  realtimeEventSchema,
  sessionSnapshot,
  sessionState,
  TERMINAL_STATES,
  utcTimestamp,
} from '../src/index.ts';

const SID = '6f1c2b0e-3a4d-4c5e-8f60-718293a4b5c6';
const EID = '0b7c1d2e-3f40-4a5b-9c6d-7e8f90a1b2c3';
const MID = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

describe('단위 원시 타입', () => {
  it('UTC 시각은 Z로 끝나는 값만 받는다', () => {
    expect(utcTimestamp.safeParse('2026-12-04T07:00:00Z').success).toBe(true);
    expect(utcTimestamp.safeParse('2026-12-04T07:00:00.123Z').success).toBe(true);
    expect(utcTimestamp.safeParse('2026-12-04T16:00:00+09:00').success).toBe(false);
    expect(utcTimestamp.safeParse('2026-12-04T07:00:00').success).toBe(false);
    expect(utcTimestamp.safeParse('2026-12-04').success).toBe(false);
  });

  it('KRW는 0 이상 정수만', () => {
    expect(krw.safeParse(30000).success).toBe(true);
    expect(krw.safeParse(0).success).toBe(true);
    expect(krw.safeParse(1000.5).success).toBe(false);
    expect(krw.safeParse(-1).success).toBe(false);
    expect(krw.safeParse('30000').success).toBe(false);
  });

  it('좌표는 위도·경도 범위를 검사한다', () => {
    expect(latLng.safeParse({ latitude: 35.5384, longitude: 129.3114 }).success).toBe(true);
    expect(latLng.safeParse({ latitude: 129.3, longitude: 35.5 }).success).toBe(false);
  });
});

describe('오류 계약', () => {
  it('docs/07 예시 형태를 받는다', () => {
    const r = apiErrorSchema.safeParse({
      error: { code: 'VERSION_CONFLICT', message: '다른 참여자가 먼저 바꿨어요', requestId: 'req_1', details: {} },
    });
    expect(r.success).toBe(true);
  });

  it('목록에 없는 코드·requestId 누락은 거부한다', () => {
    expect(apiErrorSchema.safeParse({ error: { code: 'TEAPOT', message: '', requestId: 'r' } }).success).toBe(false);
    expect(apiErrorSchema.safeParse({ error: { code: 'NOT_FOUND', message: '' } }).success).toBe(false);
  });

  it('HTTP 상태 매핑과 재시도 가능 여부', () => {
    expect(ERROR_STATUS.INVITE_EXPIRED).toBe(410);
    expect(ERROR_STATUS.PROVIDER_UNAVAILABLE).toBe(503);
    expect(isRetryable('RATE_LIMITED')).toBe(true);
    expect(isRetryable('VERSION_CONFLICT')).toBe(false);
    expect(isRetryable('FORBIDDEN')).toBe(false);
  });
});

describe('세션 상태', () => {
  it('종료 상태는 3개다', () => {
    expect([...TERMINAL_STATES].sort()).toEqual(['CANCELLED', 'COMPLETED', 'EXPIRED']);
    for (const s of TERMINAL_STATES) expect(sessionState.safeParse(s).success).toBe(true);
  });
});

describe('실시간 이벤트', () => {
  const envelope = { eventId: EID, sessionId: SID, version: 7, occurredAt: '2026-12-04T07:00:00Z' };

  it('타입별 payload를 검증한다', () => {
    expect(
      realtimeEventSchema.safeParse({
        ...envelope,
        type: 'MEMBER_JOINED',
        payload: { memberId: MID, status: 'JOINED' },
      }).success,
    ).toBe(true);
    expect(
      realtimeEventSchema.safeParse({ ...envelope, type: 'SESSION_CANCELLED', payload: { state: 'CANCELLED' } })
        .success,
    ).toBe(true);
  });

  it('선호 이벤트에 개별 선호 원문을 실으면 거부한다', () => {
    const r = realtimeEventSchema.safeParse({
      ...envelope,
      type: 'PREFERENCE_UPDATED',
      payload: { changed: true, scores: { cafe: 5 } },
    });
    expect(r.success).toBe(false);
  });

  it('위치 같은 추가 필드도 거부한다', () => {
    const r = realtimeEventSchema.safeParse({
      ...envelope,
      type: 'MEMBER_READY',
      payload: { memberId: MID, status: 'READY', location: { latitude: 37, longitude: 127 } },
    });
    expect(r.success).toBe(false);
  });

  it('버전 판단: 이하 무시, +1 reload, 건너뜀 gap', () => {
    expect(decideEvent(7, { version: 7 })).toBe('ignore');
    expect(decideEvent(7, { version: 3 })).toBe('ignore');
    expect(decideEvent(7, { version: 8 })).toBe('reload');
    expect(decideEvent(7, { version: 10 })).toBe('gap');
  });
});

describe('세션 RPC 계약', () => {
  it('DB 함수 오류(PTxxx + 코드)만 오류 코드로 바꾼다', () => {
    expect(errorCodeFromRpc({ code: 'PT409', message: 'SESSION_FULL' })).toBe('SESSION_FULL');
    expect(errorCodeFromRpc({ code: 'PT410', message: 'INVITE_EXPIRED' })).toBe('INVITE_EXPIRED');
    // 권한 거부·내부 오류는 원문을 노출하지 않도록 null
    expect(errorCodeFromRpc({ code: '42501', message: 'permission denied for table x' })).toBeNull();
    expect(errorCodeFromRpc({ code: 'PT409', message: 'something else' })).toBeNull();
    expect(errorCodeFromRpc({})).toBeNull();
  });

  it('초대 토큰은 base64url 43자만', () => {
    const ok = { token: 'a'.repeat(43), expiresAt: '2026-12-07T01:00:00.000Z' };
    expect(createInviteResponse.safeParse(ok).success).toBe(true);
    expect(createInviteResponse.safeParse({ ...ok, token: `${'a+'.repeat(21)}a` }).success).toBe(false);
  });

  it('snapshot에 auth 사용자 ID 같은 추가 필드가 있으면 거부한다', () => {
    const snap = {
      sessionId: SID,
      state: 'WAITING',
      version: 1,
      origin: { latitude: 35.5, longitude: 129.3 },
      destination: null,
      finishType: 'RETURN_TO_ORIGIN',
      startsAt: '2026-12-07T01:00:00.000Z',
      endsAt: '2026-12-07T04:00:00.000Z',
      transportMode: 'CAR',
      maxMembers: 4,
      budgetPerPerson: null,
      expiresAt: '2026-12-08T04:00:00.000Z',
      me: { memberId: MID, role: 'OWNER', status: 'JOINED' },
      members: [{ memberId: MID, nickname: '방장', role: 'OWNER', status: 'JOINED' }],
    };
    expect(sessionSnapshot.safeParse(snap).success).toBe(true);
    const leaked = { ...snap, members: [{ ...snap.members[0], userId: EID }] };
    expect(sessionSnapshot.safeParse(leaked).success).toBe(false);
  });

  it('초대 미리보기: 상태별 필드만 받고 위치·참여자 목록은 거부한다', () => {
    const open = {
      status: 'OPEN',
      ownerNickname: '방장',
      startsAt: '2026-12-07T01:00:00.000Z',
      endsAt: '2026-12-07T04:00:00.000Z',
      memberCount: 2,
      maxMembers: 4,
      inviteExpiresAt: '2026-12-07T03:00:00.000Z',
    };
    expect(invitePreviewResponse.safeParse(open).success).toBe(true);
    expect(invitePreviewResponse.safeParse({ status: 'MEMBER', sessionId: SID }).success).toBe(true);
    expect(invitePreviewResponse.safeParse({ status: 'EXPIRED' }).success).toBe(true);
    expect(invitePreviewResponse.safeParse({ ...open, origin: { latitude: 35.5, longitude: 129.3 } }).success).toBe(
      false,
    );
    expect(invitePreviewResponse.safeParse({ ...open, members: [] }).success).toBe(false);
    // 만료 상태에 세션 ID를 실으면 거부(참여자가 아닌 사람에게 ID를 알리지 않는다)
    expect(invitePreviewResponse.safeParse({ status: 'EXPIRED', sessionId: SID }).success).toBe(false);
  });

  it('내 외출방 목록은 10개까지', () => {
    const item = {
      sessionId: SID,
      state: 'WAITING',
      role: 'OWNER',
      startsAt: '2026-12-07T01:00:00.000Z',
      endsAt: '2026-12-07T04:00:00.000Z',
      memberCount: 1,
      maxMembers: 4,
    };
    expect(mySessionsResponse.safeParse({ items: [item] }).success).toBe(true);
    expect(mySessionsResponse.safeParse({ items: Array(11).fill(item) }).success).toBe(false);
  });
});
