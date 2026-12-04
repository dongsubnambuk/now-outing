// 표시용 포맷. 저장 단위 규칙: 금액 KRW 정수, 소요시간 초, 시각 UTC timestamp(표시는 Asia/Seoul).

export const DISPLAY_TIME_ZONE = 'Asia/Seoul';

const krw = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
const clock = new Intl.DateTimeFormat('ko-KR', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: DISPLAY_TIME_ZONE,
});

/** 30000 → "30,000원". 정수가 아니면 오류(금액은 KRW 정수로만 다룬다). */
export function formatKRW(amount: number): string {
  if (!Number.isInteger(amount) || amount < 0) throw new RangeError(`KRW 정수가 아님: ${amount}`);
  return `${krw.format(amount)}원`;
}

export type Price = { kind: 'free' } | { kind: 'perPerson'; krw: number; approx?: boolean } | { kind: 'unknown' };

/** 가격 미확인을 숨기지 않는다. */
export function formatPrice(price: Price): string {
  switch (price.kind) {
    case 'free':
      return '무료';
    case 'unknown':
      return '가격 미확인';
    case 'perPerson':
      return `1인 ${price.approx ? '약 ' : ''}${formatKRW(price.krw)}`;
  }
}

/** UTC ISO 문자열 또는 Date → Asia/Seoul "HH:mm" */
export function formatClock(at: string | Date): string {
  const d = typeof at === 'string' ? new Date(at) : at;
  if (Number.isNaN(d.getTime())) throw new RangeError(`잘못된 시각: ${String(at)}`);
  const parts = clock.formatToParts(d);
  const h = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const m = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${h}:${m}`;
}

/** 초 → "7시간 10분" / "45분" / "1시간". 분 단위 반올림. */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) throw new RangeError(`잘못된 시간: ${seconds}`);
  const total = Math.round(seconds / 60);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}분`;
  if (m === 0) return `${h}시간`;
  return `${h}시간 ${m}분`;
}

export type TravelMode = 'walk' | 'bus' | 'subway' | 'transit';
const MODE_LABEL: Record<TravelMode, string> = { walk: '도보', bus: '버스', subway: '지하철', transit: '대중교통' };

/** ('walk', 360) → "도보 6분" */
export function formatTravel(mode: TravelMode, seconds: number): string {
  return `${MODE_LABEL[mode]} ${formatDuration(seconds)}`;
}

/** 지도 핀처럼 공간이 좁을 때: 360 → "6분" */
export function formatMinutes(seconds: number): string {
  return `${Math.round(seconds / 60)}분`;
}
