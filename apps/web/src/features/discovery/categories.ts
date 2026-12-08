// 탐색 분류(T07). URL의 cat 값 ↔ 검색 요청 분류 ↔ 화면 아트. 데이터에 있는 분류만 둔다(ADR-026, ADR-028).
import type { CategoryKey } from '@now/ui';

export type PlaceKind = 'CAFE' | 'BAKERY_DESSERT' | 'RESTAURANT' | 'PUB' | 'ENTERTAINMENT' | 'SPORTS_LEISURE';
export type EventKind = 'FESTIVAL' | 'PERFORMANCE_EVENT';

export const FILTER_KEYS = ['all', 'event', 'cafe', 'dessert', 'food', 'pub', 'play', 'sports'] as const;
export type FilterKey = (typeof FILTER_KEYS)[number];

export interface Filter {
  key: FilterKey;
  /** 칩·제목 */
  label: string;
  /** 홈 4열 격자(3자 이내) */
  short: string;
  art: CategoryKey;
  /** 장소 분류. 없으면 장소를 찾지 않는다 */
  place?: PlaceKind;
  /** 행사만 */
  eventsOnly?: boolean;
}

export const FILTERS: readonly Filter[] = [
  { key: 'all', label: '전체', short: '전체', art: 'all' },
  { key: 'event', label: '축제·공연', short: '행사', art: 'event', eventsOnly: true },
  { key: 'cafe', label: '카페', short: '카페', art: 'cafe', place: 'CAFE' },
  { key: 'dessert', label: '빵·디저트', short: '디저트', art: 'dessert', place: 'BAKERY_DESSERT' },
  { key: 'food', label: '음식점', short: '음식점', art: 'food', place: 'RESTAURANT' },
  { key: 'pub', label: '술집', short: '술집', art: 'pub', place: 'PUB' },
  { key: 'play', label: '놀거리', short: '놀거리', art: 'play', place: 'ENTERTAINMENT' },
  { key: 'sports', label: '운동·레저', short: '레저', art: 'sports', place: 'SPORTS_LEISURE' },
];

export function filterOf(key: FilterKey): Filter {
  return FILTERS.find((f) => f.key === key) ?? (FILTERS[0] as Filter);
}

export const PLACE_ART: Record<PlaceKind, CategoryKey> = {
  CAFE: 'cafe',
  BAKERY_DESSERT: 'dessert',
  RESTAURANT: 'food',
  PUB: 'pub',
  ENTERTAINMENT: 'play',
  SPORTS_LEISURE: 'sports',
};

export const PLACE_LABEL: Record<PlaceKind, string> = {
  CAFE: '카페',
  BAKERY_DESSERT: '빵·디저트',
  RESTAURANT: '음식점',
  PUB: '술집',
  ENTERTAINMENT: '놀거리',
  SPORTS_LEISURE: '운동·레저',
};

export const EVENT_ART: Record<EventKind, CategoryKey> = { FESTIVAL: 'event', PERFORMANCE_EVENT: 'show' };
export const EVENT_LABEL: Record<EventKind, string> = { FESTIVAL: '축제', PERFORMANCE_EVENT: '공연·행사' };

/** 장소 검색 반경. places-nearby는 3km까지 새로 채운다(ADR-027) */
export const RADIUS_OPTIONS = [500, 1000, 2000, 3000] as const;
export type RadiusM = (typeof RADIUS_OPTIONS)[number];
export const DEFAULT_RADIUS: RadiusM = 1000;

export function radiusLabel(m: number): string {
  return m < 1000 ? `${m}m` : `${m / 1000}km`;
}

/** 다음으로 넓힐 반경. 이미 가장 넓으면 null */
export function widerRadius(m: RadiusM): RadiusM | null {
  const i = RADIUS_OPTIONS.indexOf(m);
  return RADIUS_OPTIONS[i + 1] ?? null;
}
