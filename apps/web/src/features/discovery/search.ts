// 라우트 검색 파라미터 스키마. 잘못된 값은 버리고(undefined) 화면은 기본 상태로 연다.
import { z } from 'zod';
import { FILTER_KEYS, RADIUS_OPTIONS, type RadiusM } from './categories.ts';

// 라우터의 주소 해석은 숫자처럼 보이는 값을 숫자로 바꾼다(?at=11440 → 11440). 문자열로 되돌린다
const textParam = z.preprocess((v) => (typeof v === 'number' ? String(v) : v), z.string());

export const originSearchSchema = z.object({
  at: textParam.optional().catch(undefined),
  near: z.string().optional().catch(undefined),
});

export const exploreSearchSchema = originSearchSchema.extend({
  cat: z.enum(FILTER_KEYS).optional().catch(undefined),
  // 주소에서는 문자열, 앱 안 이동에서는 숫자로 온다
  r: z.coerce
    .number()
    .refine((v): v is RadiusM => (RADIUS_OPTIONS as readonly number[]).includes(v))
    .optional()
    .catch(undefined),
});

export type OriginSearch = z.infer<typeof originSearchSchema>;
export type ExploreSearch = z.infer<typeof exploreSearchSchema>;
