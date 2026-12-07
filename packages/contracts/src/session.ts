// 세션·멤버 열거값(docs/06, docs/07). 상태 전이 규칙은 DB RPC가 권위를 가지며 여기서 정의하지 않는다.
import { z } from 'zod';

export const sessionState = z.enum([
  'CREATED',
  'WAITING',
  'SELECTING',
  'PLANNED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
]);
export type SessionState = z.infer<typeof sessionState>;

/** 더 이상 바뀌지 않는 상태 */
export const TERMINAL_STATES: ReadonlySet<SessionState> = new Set(['COMPLETED', 'CANCELLED', 'EXPIRED']);

export const memberRole = z.enum(['OWNER', 'MEMBER']);
export const memberStatus = z.enum(['JOINED', 'READY', 'LEFT']);
export const transportMode = z.enum(['WALK', 'CAR', 'TRANSIT']);
export const finishType = z.enum(['RETURN_TO_ORIGIN', 'FIXED', 'ANYWHERE']);
export const itineraryStatus = z.enum(['PROPOSED', 'ACTIVE', 'SUPERSEDED', 'REJECTED']);

/** 세션 정원(docs/06 max_members 1..6) */
export const MAX_MEMBERS = 6;
