// 상시 장소 검색 Edge Function(ADR-027). POST { latitude, longitude, radiusM, categories?, limit? }
// 비밀: COMMERCIAL_API_KEY(상가 OpenAPI 인증키, `supabase secrets set`으로만 넣는다). 없으면 캐시만 검색한다.
// COMMERCIAL_API_BASE는 로컬 테스트용 가짜 API 주소. 운영에서는 설정하지 않는다(키가 다른 호스트로 가지 않게 https만 허용).
import { createClient } from '@supabase/supabase-js';
import { handle } from './handler.ts';

const url = Deno.env.get('SUPABASE_URL') ?? '';
const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const serviceKey = Deno.env.get('COMMERCIAL_API_KEY') || null;
const baseOverride = Deno.env.get('COMMERCIAL_API_BASE') || undefined;
const isLocal = /^http:\/\/(kong|127\.0\.0\.1|localhost|host\.docker\.internal)(:\d+)?/.test(url);
if (baseOverride && !isLocal && !baseOverride.startsWith('https://apis.data.go.kr/')) {
  throw new Error('COMMERCIAL_API_BASE는 로컬에서만 바꿀 수 있다');
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const serviceDb = createClient(url, serviceRoleKey, noSession);

async function fetchText(target: string): Promise<{ status: number; text: string }> {
  const res = await fetch(target, { signal: AbortSignal.timeout(10_000) });
  return { status: res.status, text: await res.text() };
}

Deno.serve((req) =>
  handle(req, {
    getUserId: async (authorization) => {
      const token = authorization.replace(/^Bearer\s+/, '');
      const { data, error } = await serviceDb.auth.getUser(token);
      return error || !data.user ? null : data.user.id;
    },
    userClient: (authorization) =>
      createClient(url, anonKey, { ...noSession, global: { headers: { Authorization: authorization } } }),
    serviceDb,
    fetchText,
    serviceKey,
    baseUrl: baseOverride,
    log: (m) => console.log(m),
  }),
);
