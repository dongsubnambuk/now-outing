// 실시간 이벤트 계약(docs/07 '실시간 상태'). 이벤트는 DB commit 이후 서버가 보내는 알림일 뿐이다.
// 클라이언트는 version이 더 크면 snapshot을 다시 읽고, 중복·오래된 이벤트는 버린다.
// payload에 위치·선호 원문 같은 개인 정보를 싣지 않는다(.strict()로 추가 필드 거부).
import { z } from 'zod';
import { id, utcTimestamp, version } from './primitives.ts';
import { memberStatus, sessionState } from './session.ts';

const base = {
  eventId: id,
  sessionId: id,
  version,
  occurredAt: utcTimestamp,
};

const memberPayload = z.object({ memberId: id, status: memberStatus }).strict();
const changedPayload = z.object({ changed: z.literal(true) }).strict();
const itineraryPayload = z.object({ itineraryId: id, revision: version }).strict();

export const realtimeEventSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('MEMBER_JOINED'), payload: memberPayload }),
  z.object({ ...base, type: z.literal('MEMBER_LEFT'), payload: memberPayload }),
  z.object({ ...base, type: z.literal('MEMBER_READY'), payload: memberPayload }),
  z.object({ ...base, type: z.literal('PREFERENCE_UPDATED'), payload: changedPayload }),
  z.object({ ...base, type: z.literal('CONSTRAINT_UPDATED'), payload: changedPayload }),
  z.object({ ...base, type: z.literal('ITINERARY_GENERATED'), payload: itineraryPayload }),
  z.object({ ...base, type: z.literal('ITINERARY_CONFIRMED'), payload: itineraryPayload }),
  z.object({ ...base, type: z.literal('ITINERARY_REPLANNED'), payload: itineraryPayload }),
  z.object({ ...base, type: z.literal('ACTIVITY_COMPLETED'), payload: z.object({ stopId: id }).strict() }),
  z.object({
    ...base,
    type: z.enum(['SESSION_STARTED', 'SESSION_COMPLETED', 'SESSION_CANCELLED', 'SESSION_EXPIRED']),
    payload: z.object({ state: sessionState }).strict(),
  }),
]);

export type RealtimeEvent = z.infer<typeof realtimeEventSchema>;

export type EventDecision =
  /** 현재보다 정확히 1 큰 버전: snapshot을 다시 읽는다 */
  | 'reload'
  /** 이미 반영한 버전 이하: 버린다 */
  | 'ignore'
  /** 버전이 건너뛰었다: 놓친 이벤트가 있으므로 snapshot을 다시 읽는다 */
  | 'gap';

/**
 * 받은 이벤트를 어떻게 처리할지 정한다. 어느 경우든 화면 상태는 이벤트 payload가 아니라 서버 snapshot으로 바꾼다.
 * reload와 gap은 동작이 같지만, 누락 빈도를 관측하려고 구분한다.
 */
export function decideEvent(currentVersion: number, event: Pick<RealtimeEvent, 'version'>): EventDecision {
  if (event.version <= currentVersion) return 'ignore';
  return event.version === currentVersion + 1 ? 'reload' : 'gap';
}
