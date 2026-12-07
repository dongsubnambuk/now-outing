// 오류 계약(docs/07): {"error":{"code","message","requestId","details"}}
import { z } from 'zod';

/** 오류 코드와 HTTP 상태. docs/07 '오류 계약'의 목록 그대로다 */
export const ERROR_STATUS = {
  INVALID_INPUT: 422,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VERSION_CONFLICT: 409,
  SESSION_FULL: 409,
  INVALID_STATE: 409,
  INVITE_EXPIRED: 410,
  RATE_LIMITED: 429,
  PROVIDER_ERROR: 502,
  PROVIDER_UNAVAILABLE: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

export const errorCode = z.enum(Object.keys(ERROR_STATUS) as [ErrorCode, ...ErrorCode[]]);

export const apiErrorSchema = z.object({
  error: z.object({
    code: errorCode,
    /** 사용자에게 보여도 되는 문장. 제공처 원문·키·스택을 넣지 않는다 */
    message: z.string(),
    requestId: z.string().min(1),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

/** 클라이언트가 재시도해도 되는 오류인지. 상태 충돌·권한 오류는 재시도하지 않고 스냅샷을 다시 읽는다 */
export function isRetryable(code: ErrorCode): boolean {
  return code === 'RATE_LIMITED' || code === 'PROVIDER_UNAVAILABLE';
}
