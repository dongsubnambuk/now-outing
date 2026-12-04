// T01 벤치마크 fixture. 이름·좌표·가격·영업 상태는 모두 가짜다. 실제 장소가 아니다.
// 같은 시드로 항상 같은 데이터를 만든다(세 프레임워크가 같은 입력을 받도록).
import type { Category, Place, Region } from './schema.ts';

export const REGIONS: Region[] = [
  { id: 'seoul', name: '서울 (예시)', center: { lat: 37.5446, lng: 127.0559 } },
  { id: 'busan', name: '부산 (예시)', center: { lat: 35.1587, lng: 129.1604 } },
  { id: 'jeju', name: '제주 (예시)', center: { lat: 33.4996, lng: 126.5312 } },
];

export const PLACES_PER_REGION = 200;
export const ACTIVITIES_PER_REGION = 100;

const CATEGORIES: Category[] = ['walk', 'craft', 'cafe', 'play', 'event', 'karaoke'];

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seedOf(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function placesFor(region: Region): Place[] {
  const rnd = mulberry32(seedOf(region.id));
  return Array.from({ length: PLACES_PER_REGION }, (_, i) => {
    const n = String(i + 1).padStart(3, '0');
    const category = CATEGORIES[Math.floor(rnd() * CATEGORIES.length)] as Category;
    const r = rnd();
    const price =
      r < 0.3
        ? { kind: 'free' as const }
        : r < 0.8
          ? { kind: 'perPerson' as const, krw: Math.round(rnd() * 30) * 1000 }
          : { kind: 'unknown' as const };
    const s = rnd();
    return {
      id: `${region.id}-${n}`,
      name: `예시 장소 ${n}`,
      category,
      lat: region.center.lat + (rnd() - 0.5) * 0.04,
      lng: region.center.lng + (rnd() - 0.5) * 0.05,
      walkSeconds: 60 * (2 + Math.floor(rnd() * 28)),
      price,
      status: s < 0.6 ? 'open' : s < 0.75 ? 'closed' : 'unknown',
      source: { provider: 'fixture', externalId: `fx-${region.id}-${n}` },
    } satisfies Place;
  });
}

/** 목록용 활동 100개: 도보 시간 순 상위 100 */
export function activitiesFor(region: Region): Place[] {
  return [...placesFor(region)]
    .sort((a, b) => a.walkSeconds - b.walkSeconds || a.id.localeCompare(b.id))
    .slice(0, ACTIVITIES_PER_REGION);
}

export const DEMO_TOKEN = 'demo-0001';
