// 브라우저 Supabase 클라이언트. 공개(publishable) 키만 쓴다. 권한은 RLS·RPC가 판단한다(docs/04).
// 회원가입 없이 시작한다: 세션이 없으면 익명 로그인을 한 번 한다. 세션은 이 기기 브라우저에만 남는다.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { readPublicEnv } from './env.ts';

let cached: SupabaseClient | null | undefined;

/** 환경 변수가 없으면 null(개발 중 미설정). 화면은 '연결 설정 없음' 오류를 보여 준다 */
export function getSupabase(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const env = readPublicEnv(import.meta.env);
  cached =
    env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
      ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
        })
      : null;
  return cached;
}

const pending = new WeakMap<SupabaseClient, Promise<void>>();

/** 세션을 보장한다. 동시에 여러 요청이 와도 익명 로그인은 한 번만 한다 */
export async function ensureSession(sb: SupabaseClient): Promise<void> {
  const { data } = await sb.auth.getSession();
  if (data.session) return;
  let p = pending.get(sb);
  if (!p) {
    p = sb.auth
      .signInAnonymously()
      .then(({ error }) => {
        if (error) throw error;
      })
      .finally(() => pending.delete(sb));
    pending.set(sb, p);
  }
  await p;
}
