// 활동 검색 응답 계약(supabase/migrations/*_ingest_search_rpc.sql search_activities).
// 날짜는 Asia/Seoul 기준 'YYYY-MM-DD', 시각은 원천에 있을 때만 'HH:MM'. 확인되지 않은 값은 null이다.
import { z } from 'zod';
import { id, latLng, meters, utcTimestamp } from './primitives.ts';

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);

export const activityCategory = z.enum(['FESTIVAL', 'PERFORMANCE_EVENT']);
/** 원천의 유료/무료 구분. UNKNOWN은 무료가 아니다 */
export const feeLabel = z.enum(['FREE', 'PAID', 'MIXED', 'UNKNOWN']);

export const activityQuality = z
  .object({
    /** DATE_ONLY: 날짜만 확인. 시각·운영시간을 만들지 않는다 */
    schedule: z.enum(['DATE_ONLY', 'START_TIME_LISTED']),
    /** TEXT_ONLY: 원문 금액 문장만 있고 정수 금액은 확인되지 않음 */
    price: z.enum(['TEXT_ONLY', 'LABEL_ONLY', 'UNKNOWN']),
    reservation: z.enum(['UNKNOWN']),
    coordinates: z.enum(['PROVIDER']),
  })
  .strict();

export const activitySearchItem = z
  .object({
    activityId: id,
    title: z.string().min(1),
    categoryCode: activityCategory,
    eventStartDate: localDate,
    eventEndDate: localDate,
    localStartTime: localTime.nullable(),
    localEndTime: localTime.nullable(),
    fee: z.object({ label: feeLabel, text: z.string().nullable() }).strict(),
    homepageUrl: z
      .string()
      .regex(/^https?:\/\//)
      .nullable(),
    organizer: z.string().nullable(),
    place: z
      .object({
        placeId: id,
        name: z.string().min(1),
        address: z.string().nullable(),
        regionCode: z
          .string()
          .regex(/^\d{2}$/)
          .nullable(),
        location: latLng.strict(),
        distanceM: meters,
      })
      .strict(),
    source: z
      .object({
        code: z.string(),
        name: z.string(),
        providerOrg: z.string().nullable(),
        /** 원천의 데이터기준일자 */
        dataAsOf: localDate.nullable(),
        /** 우리가 수집한 시각 */
        fetchedAt: utcTimestamp,
        attribution: z.string().min(1),
        url: z.url(),
      })
      .strict(),
    quality: activityQuality,
  })
  .strict();

export const activitySearchResponse = z
  .object({
    items: z.array(activitySearchItem),
    total: z.number().int().nonnegative(),
    truncated: z.boolean(),
    /** 출처별 마지막 성공 수집. null이면 아직 수집하지 않은 출처(데이터 없음과 구분) */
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

export type ActivitySearchResponse = z.infer<typeof activitySearchResponse>;
