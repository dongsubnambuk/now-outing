// 세션 RPC 응답 계약(supabase/migrations/*_session_rpc.sql). DB 함수가 돌려주는 JSON을 런타임에 검증한다.
import { z } from 'zod';
import { type ErrorCode, errorCode } from './errors.ts';
import { id, krw, latLng, utcTimestamp, version } from './primitives.ts';
import { finishType, memberRole, memberStatus, sessionState, transportMode } from './session.ts';

export const createSessionResponse = z.object({ sessionId: id, version }).strict();

/** token은 발급 응답에서 한 번만 온다. 저장·로그 금지 */
export const createInviteResponse = z
  .object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), expiresAt: utcTimestamp })
  .strict();

export const joinSessionResponse = z.object({ sessionId: id, memberId: id, version, rejoined: z.boolean() }).strict();

export const sessionVersionResponse = z.object({ sessionId: id, version }).strict();

/** 다른 참여자에게 보이는 정보. auth 사용자 ID·위치·개인 조건은 없다 */
export const publicMember = z
  .object({ memberId: id, nickname: z.string().min(1).max(20), role: memberRole, status: memberStatus })
  .strict();

export const sessionSnapshot = z
  .object({
    sessionId: id,
    state: sessionState,
    version,
    origin: latLng.strict(),
    destination: latLng.strict().nullable(),
    finishType,
    startsAt: utcTimestamp,
    endsAt: utcTimestamp,
    transportMode,
    maxMembers: z.number().int().min(1).max(6),
    budgetPerPerson: krw.nullable(),
    expiresAt: utcTimestamp,
    me: z.object({ memberId: id, role: memberRole, status: memberStatus }).strict(),
    members: z.array(publicMember),
  })
  .strict();

export type SessionSnapshot = z.infer<typeof sessionSnapshot>;

/**
 * 초대 링크 미리보기(preview_invite). 참여 전에 링크 상태를 구분한다(docs/02 /join).
 * 위치·참여자 이름 목록은 주지 않는다. OPEN일 때만 방장 이름·시간·인원을 준다.
 */
export const invitePreviewResponse = z.discriminatedUnion('status', [
  z.object({ status: z.literal('MEMBER'), sessionId: id }).strict(),
  z.object({ status: z.literal('CLOSED') }).strict(),
  z.object({ status: z.literal('EXPIRED') }).strict(),
  z.object({ status: z.literal('STARTED') }).strict(),
  z
    .object({
      status: z.literal('FULL'),
      memberCount: z.number().int().min(1).max(6),
      maxMembers: z.number().int().min(1).max(6),
    })
    .strict(),
  z
    .object({
      status: z.literal('OPEN'),
      ownerNickname: z.string().min(1).max(20).nullable(),
      startsAt: utcTimestamp,
      endsAt: utcTimestamp,
      memberCount: z.number().int().min(0).max(6),
      maxMembers: z.number().int().min(1).max(6),
      inviteExpiresAt: utcTimestamp,
    })
    .strict(),
]);
export type InvitePreview = z.infer<typeof invitePreviewResponse>;

/** 내가 참여 중인 진행 중 외출방(list_my_sessions). 재입장용 */
export const mySessionsResponse = z
  .object({
    items: z
      .array(
        z
          .object({
            sessionId: id,
            state: sessionState,
            role: memberRole,
            startsAt: utcTimestamp,
            endsAt: utcTimestamp,
            memberCount: z.number().int().min(1).max(6),
            maxMembers: z.number().int().min(1).max(6),
          })
          .strict(),
      )
      .max(10),
  })
  .strict();
export type MySessions = z.infer<typeof mySessionsResponse>;

/**
 * RPC 오류를 docs/07 오류 코드로 바꾼다. DB 함수는 SQLSTATE 'PTxxx'와 message=오류 코드로 실패한다.
 * 그 밖의 오류(권한 거부, 스키마 오류 등)는 null: 호출 측에서 내부 오류로 처리하고 원문을 사용자에게 보이지 않는다.
 */
export function errorCodeFromRpc(error: { code?: string | undefined; message?: string | undefined }): ErrorCode | null {
  if (!error.code?.startsWith('PT')) return null;
  const parsed = errorCode.safeParse(error.message);
  return parsed.success ? parsed.data : null;
}
