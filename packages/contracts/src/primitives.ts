// 단위 규칙(CLAUDE.md, docs/06): 시각은 UTC ISO 문자열, 금액 KRW 정수, 거리 m 정수, 소요시간 초 정수.
import { z } from 'zod';

/** UTC 시각. 'Z'로 끝나는 ISO 8601만 받는다(오프셋 표기·날짜만 있는 값 거부) */
export const utcTimestamp = z.iso.datetime({ offset: false, local: false });

/** 원화 금액(정수, 0 이상). 가격 미확인은 이 타입이 아니라 null/별도 상태로 표현한다 */
export const krw = z.number().int().nonnegative();

/** 거리(미터, 정수) */
export const meters = z.number().int().nonnegative();

/** 소요시간(초, 정수) */
export const seconds = z.number().int().nonnegative();

/** WGS84 좌표. 국내 범위 검사는 도메인 계층에서 한다(해외 출발지 거부 정책은 별도) */
export const latLng = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

/** DB 기본 키(UUID, docs/06) */
export const id = z.uuid();

/** 낙관적 동시성 제어 버전(bigint >= 0). JS 안전 정수 범위로 제한한다 */
export const version = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);

export type LatLng = z.infer<typeof latLng>;
