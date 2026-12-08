// 외출방 API(T08). DB RPC(supabase/migrations/*_session_rpc.sql, *_invite_preview.sql)를 부른다.
// 상태는 DB 트랜잭션이 정한다. 화면은 응답을 계약(Zod)으로 검증한 복제본만 쓴다.
// 초대 토큰은 이 모듈 밖으로 로그·저장소에 남기지 않는다(URL에 담아 공유만 한다).
import {
  createInviteResponse,
  createSessionResponse,
  type ErrorCode,
  errorCodeFromRpc,
  type InvitePreview,
  invitePreviewResponse,
  joinSessionResponse,
  type MySessions,
  mySessionsResponse,
  type SessionSnapshot,
  sessionSnapshot,
  sessionVersionResponse,
} from '@now/contracts';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { z } from 'zod';
import { ensureSession } from '../../lib/supabase.ts';

export type OutingErrorCode = ErrorCode | 'NOT_CONFIGURED' | 'NETWORK' | 'INVALID_RESPONSE' | 'SERVER';

export class OutingError extends Error {
  readonly code: OutingErrorCode;
  /** TanStack Query 재시도 판단(lib/query.ts). 상태 충돌·권한·만료는 다시 보내도 같은 결과다 */
  readonly retryable: boolean;
  constructor(code: OutingErrorCode) {
    super(code);
    this.name = 'OutingError';
    this.code = code;
    this.retryable = code === 'NETWORK' || code === 'SERVER';
  }
}

export const isOutingError = (e: unknown, ...codes: OutingErrorCode[]): e is OutingError =>
  e instanceof OutingError && (codes.length === 0 || codes.includes(e.code));

function isNetworkError(e: unknown): boolean {
  if (e instanceof TypeError) return true;
  const name = (e as { name?: unknown } | null)?.name;
  return name === 'AuthRetryableFetchError';
}

async function ready(sb: SupabaseClient | null): Promise<SupabaseClient> {
  if (!sb) throw new OutingError('NOT_CONFIGURED');
  try {
    await ensureSession(sb);
  } catch (e) {
    throw new OutingError(isNetworkError(e) ? 'NETWORK' : 'UNAUTHENTICATED');
  }
  return sb;
}

/** RPC 호출 → 오류 코드 매핑 → 응답 검증. 서버 원문 메시지는 화면에 넘기지 않는다 */
async function call<S extends z.ZodType>(
  sbOrNull: SupabaseClient | null,
  fn: string,
  args: Record<string, unknown>,
  schema: S,
): Promise<z.infer<S>> {
  const sb = await ready(sbOrNull);
  let res: Awaited<ReturnType<SupabaseClient['rpc']>>;
  try {
    res = await sb.rpc(fn, args);
  } catch (e) {
    throw new OutingError(isNetworkError(e) ? 'NETWORK' : 'SERVER');
  }
  if (res.error) {
    const status = (res as { status?: number }).status ?? 0;
    if (status === 0) throw new OutingError('NETWORK');
    const code = errorCodeFromRpc(res.error);
    if (code) throw new OutingError(code);
    // 42501: 권한 없음(익명 세션이 사라진 경우 등)
    if (status === 401 || res.error.code === '42501') throw new OutingError('UNAUTHENTICATED');
    throw new OutingError('SERVER');
  }
  const parsed = schema.safeParse(res.data);
  if (!parsed.success) throw new OutingError('INVALID_RESPONSE');
  return parsed.data;
}

/** 이번 단계에서 고르는 끝내는 방식. 정해진 도착지(FIXED)는 도착지 선택 화면이 생길 때 연다 */
export type OutingFinish = 'RETURN_TO_ORIGIN' | 'ANYWHERE';
export type OutingTransport = 'WALK' | 'TRANSIT' | 'CAR';

export interface CreateOutingInput {
  /** 줄인 좌표(시군구 대표점 또는 소수 3자리 현재 위치). 정확한 위치는 보내지 않는다 */
  origin: { lat: number; lng: number };
  startsAt: Date;
  endsAt: Date;
  transportMode: OutingTransport;
  finishType: OutingFinish;
  maxMembers: number;
  nickname: string;
  budgetPerPerson: number | null;
}

export function createOuting(sb: SupabaseClient | null, input: CreateOutingInput, idempotencyKey: string) {
  return call(
    sb,
    'create_session',
    {
      p_origin_lat: input.origin.lat,
      p_origin_lng: input.origin.lng,
      p_finish_type: input.finishType,
      p_starts_at: input.startsAt.toISOString(),
      p_ends_at: input.endsAt.toISOString(),
      p_transport_mode: input.transportMode,
      p_max_members: input.maxMembers,
      p_nickname: input.nickname,
      p_idempotency_key: idempotencyKey,
      p_budget_per_person: input.budgetPerPerson,
    },
    createSessionResponse,
  );
}

/** 초대 링크 기본 유효 시간. DB가 외출방 만료 시각보다 길게 주지 않는다 */
export const INVITE_TTL_SECONDS = 24 * 3600;

export function createInvite(sb: SupabaseClient | null, sessionId: string) {
  return call(
    sb,
    'create_invite',
    { p_session_id: sessionId, p_expires_in_seconds: INVITE_TTL_SECONDS },
    createInviteResponse,
  );
}

export function previewInvite(sb: SupabaseClient | null, token: string): Promise<InvitePreview> {
  return call(sb, 'preview_invite', { p_token: token }, invitePreviewResponse);
}

export function joinOuting(sb: SupabaseClient | null, token: string, nickname: string) {
  return call(sb, 'join_session', { p_token: token, p_nickname: nickname }, joinSessionResponse);
}

export function leaveOuting(sb: SupabaseClient | null, sessionId: string, expectedVersion: number) {
  return call(
    sb,
    'leave_session',
    { p_session_id: sessionId, p_expected_version: expectedVersion },
    sessionVersionResponse,
  );
}

export function cancelOuting(sb: SupabaseClient | null, sessionId: string, expectedVersion: number) {
  return call(
    sb,
    'cancel_session',
    { p_session_id: sessionId, p_expected_version: expectedVersion },
    sessionVersionResponse,
  );
}

export function getSnapshot(sb: SupabaseClient | null, sessionId: string): Promise<SessionSnapshot> {
  return call(sb, 'get_session_snapshot', { p_session_id: sessionId }, sessionSnapshot);
}

export function listMySessions(sb: SupabaseClient | null): Promise<MySessions> {
  return call(sb, 'list_my_sessions', {}, mySessionsResponse);
}

/** 멱등 키(DB 형식 ^[A-Za-z0-9_-]{8,128}$). 24바이트 난수 → base64url 32자 */
export function newIdempotencyKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}

/**
 * 같은 내용으로 다시 보내면 같은 키와 같은 요청을 쓴다(응답을 못 받고 재시도해도 외출방이 하나만 생긴다).
 * 내용이 바뀌면 새 키를 만든다(DB는 같은 키에 다른 내용을 받으면 거부한다).
 * '지금 시작'은 누를 때마다 시작 시각이 달라지므로 비교에서 빼고 처음 보낸 시작 시각을 다시 쓴다.
 */
export function idempotencyKeys(gen: () => string = newIdempotencyKey) {
  let last: { fingerprint: string; input: CreateOutingInput; key: string } | null = null;
  return (input: CreateOutingInput, opts: { startIsNow: boolean }): { input: CreateOutingInput; key: string } => {
    const fingerprint = JSON.stringify({
      ...input,
      startsAt: opts.startIsNow ? 'now' : input.startsAt.toISOString(),
      endsAt: input.endsAt.toISOString(),
    });
    if (last?.fingerprint !== fingerprint) last = { fingerprint, input, key: gen() };
    return { input: last.input, key: last.key };
  };
}
