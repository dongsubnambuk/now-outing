// 검색 응답 → 화면 모델. 원천에 없는 값(영업시간, 가격, 이동 시간)을 만들지 않는다.
import type { ActivitySearchResponse, PlacesNearbyResponse } from '@now/contracts';
import type { PlaceView, Price } from '@now/ui';
import { EVENT_ART, EVENT_LABEL, type EventKind, PLACE_ART, PLACE_LABEL, type PlaceKind } from './categories.ts';

export type EventItem = ActivitySearchResponse['items'][number];
export type PlaceItem = PlacesNearbyResponse['items'][number];

/** 'YYYY-MM-DD' → '12월 31일' */
export function monthDay(date: string): string {
  const [, m, d] = date.split('-');
  return `${Number(m)}월 ${Number(d)}일`;
}

function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** 행사 날짜 상태(Asia/Seoul 오늘 기준). 시각은 원천에 있을 때만 상세에서 보여 준다 */
export function eventStatusLabel(start: string, end: string, today: string): string {
  if (today < start) {
    const d = dayDiff(today, start);
    return d === 1 ? '내일 시작' : `${monthDay(start)} 시작`;
  }
  if (end === today) return '오늘까지';
  if (start === end) return '오늘';
  // 좁은 카드에서 줄바꿈되지 않게 짧게 쓴다. 시작일이 지났으므로 '~까지'가 곧 진행 중이다
  return `${monthDay(end)}까지`;
}

export function eventPeriod(start: string, end: string): string {
  return start === end ? monthDay(start) : `${monthDay(start)} ~ ${monthDay(end)}`;
}

export function feePrice(label: EventItem['fee']['label']): Price {
  if (label === 'FREE') return { kind: 'free' };
  if (label === 'PAID') return { kind: 'paid' };
  return { kind: 'unknown' };
}

export const FEE_LABEL: Record<EventItem['fee']['label'], string> = {
  FREE: '무료',
  PAID: '유료',
  MIXED: '유료·무료 섞임',
  UNKNOWN: '요금 정보 없음',
};

export function eventToView(e: EventItem, today: string): PlaceView {
  const kind = e.categoryCode as EventKind;
  return {
    id: e.activityId,
    name: e.title,
    category: EVENT_ART[kind],
    kindLabel: EVENT_LABEL[kind],
    subtitle: e.place.name,
    distanceM: e.place.distanceM,
    status: { tone: 'event', label: eventStatusLabel(e.eventStartDate, e.eventEndDate, today) },
    price: feePrice(e.fee.label),
  };
}

export function placeToView(p: PlaceItem): PlaceView {
  const kind = p.categoryCode as PlaceKind;
  return {
    id: p.placeId,
    name: p.name,
    category: PLACE_ART[kind],
    kindLabel: p.categoryDetail?.trim() || PLACE_LABEL[kind],
    distanceM: p.distanceM,
    status: { tone: 'unknown', label: '영업시간 미확인' },
    price: { kind: 'unknown' },
  };
}

/** 'https://'·'http://' 주소만 링크로 연다(계약도 같은 규칙). 그 외는 null */
export function safeHttpUrl(u: string | null): string | null {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** UTC 시각 → Asia/Seoul 'M월 D일' */
export function seoulMonthDay(iso: string): string {
  const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(iso));
  return monthDay(d);
}
