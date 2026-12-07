// 통합 테스트 도우미. 접속 정보는 실행 중인 로컬 스택에서 `supabase status -o env`로 읽는다.
// 로컬 스택의 키는 Supabase CLI가 모든 로컬 프로젝트에 쓰는 개발용 고정값이다. 그래도 파일·로그에 남기지 않는다.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { errorCodeFromRpc } from '@now/contracts';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../src/database.types.ts';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));

function readStatus(): Record<string, string> {
  const out = execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env', '--workdir', repoRoot], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const env: Record<string, string> = {};
  for (const line of out.split('\n')) {
    const m = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
    if (m?.[1] && m[2] !== undefined) env[m[1]] = m[2];
  }
  return env;
}

const status = readStatus();
const API_URL = status.API_URL;
const PUBLISHABLE_KEY = status.PUBLISHABLE_KEY ?? status.ANON_KEY;
const SECRET_KEY = status.SECRET_KEY ?? status.SERVICE_ROLE_KEY;
if (!API_URL || !PUBLISHABLE_KEY || !SECRET_KEY) {
  throw new Error('로컬 Supabase 스택이 없다. `pnpm db:start` 후 다시 실행한다.');
}

export type Db = SupabaseClient<Database>;

const options = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };

/** 로그인하지 않은 클라이언트(anon 역할) */
export function anonClient(): Db {
  return createClient<Database>(API_URL as string, PUBLISHABLE_KEY as string, options);
}

/** 익명 로그인한 사용자(authenticated 역할). 실제 로컬 GoTrue를 호출한다 */
export async function signInAnon(): Promise<{ db: Db; userId: string; isAnonymous: boolean }> {
  const db = anonClient();
  const { data, error } = await db.auth.signInAnonymously();
  if (error || !data.user) throw new Error(`익명 로그인 실패: ${error?.message}`);
  return { db, userId: data.user.id, isAnonymous: data.user.is_anonymous ?? false };
}

/** 요청 헤더의 토큰으로 만든 사용자 클라이언트(Edge Function의 userClient와 같은 방식) */
export function clientWithAuthorization(authorization: string): Db {
  return createClient<Database>(API_URL as string, PUBLISHABLE_KEY as string, {
    ...options,
    global: { headers: { Authorization: authorization } },
  });
}

/** 검증용 관리자 클라이언트(RLS 우회). 테스트에서 저장 상태 확인·시각 조작에만 쓴다 */
export function adminClient(): Db {
  return createClient<Database>(API_URL as string, SECRET_KEY as string, options);
}

/** RPC 실패를 docs/07 오류 코드로. 성공하면 테스트 실패 */
export async function expectRpcError(
  call: PromiseLike<{ error: { code?: string; message?: string } | null }>,
): Promise<string> {
  const { error } = await call;
  if (!error) throw new Error('오류를 기대했지만 성공했다');
  return errorCodeFromRpc(error) ?? `RAW:${error.code}`;
}

export function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3_600_000).toISOString();
}

let seq = 0;
export function idemKey(): string {
  seq += 1;
  return `test-${Date.now().toString(36)}-${seq}-${Math.random().toString(36).slice(2, 10)}`;
}

/** 울산 시청 부근 좌표. 실제 사용자 위치가 아니다(테스트 고정값) */
export const ORIGIN = { lat: 35.5384, lng: 129.3114 };

export function sessionInput(over: Partial<Database['public']['Functions']['create_session']['Args']> = {}) {
  return {
    p_origin_lat: ORIGIN.lat,
    p_origin_lng: ORIGIN.lng,
    p_finish_type: 'RETURN_TO_ORIGIN',
    p_starts_at: hoursFromNow(1),
    p_ends_at: hoursFromNow(4),
    p_transport_mode: 'CAR',
    p_max_members: 4,
    p_nickname: '방장',
    p_idempotency_key: idemKey(),
    p_budget_per_person: 30000,
    ...over,
  };
}
