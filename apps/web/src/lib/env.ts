// 브라우저에 노출되는 환경 변수만 검증한다. 여기 없는 변수는 번들에 넣지 않는다.
// 서버 비밀(SUPABASE_SERVICE_ROLE_KEY, 제공처 키)은 VITE_ 접두어를 쓰지 않으므로 Vite가 번들에 넣지 않는다.
import { z } from 'zod';

export const publicEnvSchema = z
  .object({
    /** Supabase 프로젝트 URL. T05 전까지는 비어 있을 수 있다 */
    VITE_SUPABASE_URL: z.url().optional(),
    /** Supabase 공개(publishable) 키. RLS 전제의 공개 키만 허용 */
    VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  })
  .strict();

export type PublicEnv = z.infer<typeof publicEnvSchema>;

const ALLOWED = new Set(Object.keys(publicEnvSchema.shape));

/** import.meta.env에서 VITE_ 변수만 골라 검증한다. 허용 목록 밖의 VITE_ 변수가 있으면 실패한다 */
export function readPublicEnv(raw: Record<string, unknown>): PublicEnv {
  const picked: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!k.startsWith('VITE_')) continue;
    if (!ALLOWED.has(k)) throw new Error(`허용되지 않은 공개 환경 변수: ${k}`);
    if (v !== '') picked[k] = v;
  }
  return publicEnvSchema.parse(picked);
}
