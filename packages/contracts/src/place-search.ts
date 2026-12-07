// 상시 장소 검색 응답 계약(supabase/migrations/*_store_places.sql search_places).
// 상가(상권)정보에는 운영시간·가격·예약 정보가 없다. 그래서 quality는 항상 UNKNOWN이고, 화면에서 "확인 필요"로 보여야 한다.
import { z } from 'zod';
import { id, latLng, meters, utcTimestamp } from './primitives.ts';

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const placeCategory = z.enum(['CAFE', 'BAKERY_DESSERT', 'RESTAURANT', 'PUB', 'ENTERTAINMENT', 'SPORTS_LEISURE']);

export const placeQuality = z
  .object({
    hours: z.enum(['UNKNOWN']),
    price: z.enum(['UNKNOWN']),
    reservation: z.enum(['UNKNOWN']),
    /** 원천 기준일에 영업 중으로 등록돼 있었다는 뜻. 지금 열려 있다는 뜻이 아니다 */
    openStatus: z.enum(['REGISTERED_AT_SOURCE_DATE']),
    coordinates: z.enum(['PROVIDER']),
  })
  .strict();

export const placeSearchItem = z
  .object({
    placeId: id,
    name: z.string().min(1),
    categoryCode: placeCategory,
    /** 원천 업종 소분류 이름(예: '카페', '돼지고기 구이/찜') */
    categoryDetail: z.string().nullable(),
    address: z.string().nullable(),
    regionCode: z
      .string()
      .regex(/^\d{2}$/)
      .nullable(),
    /** 층 원문(예: '1', 'B1') */
    floor: z.string().nullable(),
    location: latLng.strict(),
    distanceM: meters,
    source: z
      .object({
        code: z.string(),
        name: z.string(),
        /** 원천 파일 기준일 */
        dataAsOf: localDate.nullable(),
        fetchedAt: utcTimestamp,
        attribution: z.string().min(1),
        url: z.url(),
      })
      .strict(),
    quality: placeQuality,
  })
  .strict();

export const placeSearchResponse = z
  .object({
    items: z.array(placeSearchItem),
    /** 반경 안 장소 수. 1,000에서 멈춘다(totalCapped) */
    total: z.number().int().nonnegative().max(1000),
    totalCapped: z.boolean(),
    truncated: z.boolean(),
    sources: z.array(
      z
        .object({
          code: z.string(),
          name: z.string(),
          lastSuccessAt: utcTimestamp.nullable(),
          referenceDate: localDate.nullable(),
        })
        .strict(),
    ),
  })
  .strict();

export type PlaceSearchResponse = z.infer<typeof placeSearchResponse>;

/** 온디맨드 캐시 채우기 결과(Edge Function places-nearby, ADR-027). PARTIAL이면 화면에 "일부 지역만 표시" 안내 */
export const placeCoverage = z
  .object({
    status: z.enum(['COMPLETE', 'PARTIAL']),
    reasons: z.array(
      z.enum([
        'DAILY_LIMIT',
        'USER_LIMIT',
        'PROVIDER_ERROR',
        'PROVIDER_NOT_CONFIGURED',
        'RADIUS_TOO_LARGE',
        'IN_PROGRESS',
      ]),
    ),
  })
  .strict();

export const placesNearbyRequest = z
  .object({
    latitude: z.number().min(33).max(38.7),
    longitude: z.number().min(124.5).max(132),
    radiusM: z.number().int().min(100).max(20000),
    categories: z.array(placeCategory).min(1).max(6).optional(),
    limit: z.number().int().min(1).max(100).optional(),
  })
  .strict();

export const placesNearbyResponse = placeSearchResponse.extend({ coverage: placeCoverage }).strict();

export type PlacesNearbyRequest = z.infer<typeof placesNearbyRequest>;
export type PlacesNearbyResponse = z.infer<typeof placesNearbyResponse>;
