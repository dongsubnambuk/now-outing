// 표준데이터(축제·공연행사) 일일 동기화 Edge Function(ADR-028). pg_cron이 하루 1번 부른다.
// 비밀(`supabase secrets set`으로만 넣는다):
//   PUBLIC_STD_API_KEY  공공데이터포털 인증키(없으면 COMMERCIAL_API_KEY를 쓴다. 포털 인증키는 계정 단위다)
//   EVENTS_SYNC_SECRET  호출 비밀(32자 이상 무작위). Vault events_sync_secret과 같은 값
// PUBLIC_STD_API_BASE는 로컬 테스트용 가짜 API 주소. 로컬 Supabase가 아니면 거부한다.
import { createClient } from '@supabase/supabase-js';
import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const serviceKey = Deno.env.get('PUBLIC_STD_API_KEY') || Deno.env.get('COMMERCIAL_API_KEY') || null;
const syncSecret = Deno.env.get('EVENTS_SYNC_SECRET') || null;
const baseOverride = Deno.env.get('PUBLIC_STD_API_BASE') || undefined;
const isLocal = /^http:\/\/(kong|127\.0\.0\.1|localhost|host\.docker\.internal)(:\d+)?/.test(url);
if (baseOverride && !isLocal && baseOverride !== 'https://api.data.go.kr/openapi') {
  throw new Error('PUBLIC_STD_API_BASE는 로컬에서만 바꿀 수 있다');
}

const serviceDb = createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

async function fetchText(target: string): Promise<{ status: number; text: string }> {
  const res = await fetch(target, { signal: AbortSignal.timeout(30_000) });
  return { status: res.status, text: await res.text() };
}

Deno.serve((req) =>
  handle(req, { syncSecret, serviceDb, fetchText, serviceKey, baseUrl: baseOverride, log: (m) => console.log(m) }),
);
