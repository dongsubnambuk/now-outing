// 테스트 fixture(T08): 외출방 RPC 응답. 실제 외출방·사람이 아니다. 시각은 fixClock(2026-12-08 12:00 KST) 기준.
import type { InvitePreview, MySessions, SessionSnapshot } from '@now/contracts';

export const SID = '5e55e55e-0000-4000-8000-000000000001';
const OWNER_MID = '5e55e55e-0000-4000-8000-0000000000a1';
const FRIEND_MID = '5e55e55e-0000-4000-8000-0000000000a2';
/** 형식만 맞춘 가짜 토큰(43자). 실제 발급 토큰이 아니다 */
export const FAKE_TOKEN = 'e2eFakeInviteToken_0123456789abcdefghijklmn';

export const SNAPSHOT_OWNER: SessionSnapshot = {
  sessionId: SID,
  state: 'CREATED',
  version: 1,
  origin: { latitude: 37.556, longitude: 126.923 },
  destination: null,
  finishType: 'RETURN_TO_ORIGIN',
  startsAt: '2026-12-08T03:00:00Z',
  endsAt: '2026-12-08T07:30:00Z',
  transportMode: 'TRANSIT',
  maxMembers: 4,
  budgetPerPerson: 30_000,
  expiresAt: '2026-12-09T07:30:00Z',
  me: { memberId: OWNER_MID, role: 'OWNER', status: 'JOINED' },
  members: [
    { memberId: OWNER_MID, nickname: '테스트민지', role: 'OWNER', status: 'JOINED' },
    { memberId: FRIEND_MID, nickname: '테스트민호', role: 'MEMBER', status: 'JOINED' },
  ],
};

export const SNAPSHOT_MEMBER: SessionSnapshot = {
  ...SNAPSHOT_OWNER,
  me: { memberId: FRIEND_MID, role: 'MEMBER', status: 'JOINED' },
};

export const SNAPSHOT_SOLO: SessionSnapshot = {
  ...SNAPSHOT_OWNER,
  maxMembers: 1,
  budgetPerPerson: null,
  transportMode: 'WALK',
  members: [SNAPSHOT_OWNER.members[0] as SessionSnapshot['members'][number]],
};

export const PREVIEW_OPEN: InvitePreview = {
  status: 'OPEN',
  ownerNickname: '테스트민지',
  startsAt: '2026-12-08T03:00:00Z',
  endsAt: '2026-12-08T07:30:00Z',
  memberCount: 2,
  maxMembers: 4,
  inviteExpiresAt: '2026-12-09T03:00:00Z',
};

export const MINE: MySessions = {
  items: [
    {
      sessionId: SID,
      state: 'CREATED',
      role: 'MEMBER',
      startsAt: '2026-12-08T03:00:00Z',
      endsAt: '2026-12-08T07:30:00Z',
      memberCount: 2,
      maxMembers: 4,
    },
  ],
};

export const INVITE = { token: FAKE_TOKEN, expiresAt: '2026-12-09T03:00:00Z' };
