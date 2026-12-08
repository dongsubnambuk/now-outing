// 탐색 기준 위치(T07). URL 검색 파라미터가 권위 있는 상태다(ADR-029).
//   ?at=11440          시군구 직접 선택(대표 좌표 사용)
//   ?near=37.566,126.978  현재 위치(소수 3자리 ≈ 100m로 줄여 URL에 남긴다)
// 정확한 현재 위치는 URL·저장소·서버 기록에 남기지 않는다. 검색 요청에도 줄인 값만 보낸다.
import { getSigungu, type Sigungu } from './regions.ts';

/** 서비스 범위(places-nearby 요청 계약과 같다) */
export const KOREA_BOUNDS = { minLat: 33, maxLat: 38.7, minLng: 124.5, maxLng: 132 } as const;

export type SearchOrigin = { kind: 'area'; code: string } | { kind: 'here'; lat: number; lng: number };

export interface ResolvedOrigin {
  origin: SearchOrigin;
  lat: number;
  lng: number;
  /** 화면 제목용(예: '서울 마포구', '현재 위치') */
  label: string;
  /** 기준점 설명 */
  basis: 'AREA_HUB' | 'DEVICE_APPROX';
  area?: Sigungu;
}

export function inKorea(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= KOREA_BOUNDS.minLat &&
    lat <= KOREA_BOUNDS.maxLat &&
    lng >= KOREA_BOUNDS.minLng &&
    lng <= KOREA_BOUNDS.maxLng
  );
}

/** 소수 3자리(위도 약 110m)로 줄인다 */
export function coarse(v: number): number {
  return Math.round(v * 1000) / 1000;
}

export function hereOrigin(lat: number, lng: number): SearchOrigin | null {
  const o = { kind: 'here' as const, lat: coarse(lat), lng: coarse(lng) };
  return inKorea(o.lat, o.lng) ? o : null;
}

export interface OriginParams {
  at?: string;
  near?: string;
}

/** URL 파라미터 → 기준 위치. 형식이 틀리거나 범위 밖이면 null(화면은 '위치 정하기' 상태) */
export function parseOrigin(p: OriginParams): SearchOrigin | null {
  if (typeof p.at === 'string' && /^\d{5}$/.test(p.at) && getSigungu(p.at)) return { kind: 'area', code: p.at };
  if (typeof p.near === 'string') {
    const m = /^(-?\d{1,3}(?:\.\d{1,6})?),(-?\d{1,3}(?:\.\d{1,6})?)$/.exec(p.near);
    if (m) return hereOrigin(Number(m[1]), Number(m[2]));
  }
  return null;
}

export function originToParams(o: SearchOrigin): OriginParams {
  return o.kind === 'area' ? { at: o.code } : { near: `${coarse(o.lat)},${coarse(o.lng)}` };
}

export function resolveOrigin(o: SearchOrigin | null): ResolvedOrigin | null {
  if (!o) return null;
  if (o.kind === 'here') {
    if (!inKorea(o.lat, o.lng)) return null;
    return { origin: o, lat: o.lat, lng: o.lng, label: '현재 위치', basis: 'DEVICE_APPROX' };
  }
  const area = getSigungu(o.code);
  if (!area) return null;
  return { origin: o, lat: area.lat, lng: area.lng, label: area.label, basis: 'AREA_HUB', area };
}

export function sameOrigin(a: SearchOrigin | null, b: SearchOrigin | null): boolean {
  if (!a || !b) return a === b;
  if (a.kind === 'area' && b.kind === 'area') return a.code === b.code;
  if (a.kind === 'here' && b.kind === 'here') return a.lat === b.lat && a.lng === b.lng;
  return false;
}
