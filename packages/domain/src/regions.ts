// 광역자치단체(16, ADR-022)와 시군구(생성 데이터) 조회. 브라우저·서버 공용 순수 함수.
// 시도 코드는 상가(상권)정보 2026-07 코드표와 같다(packages/providers/src/regions.ts). 생성기가 둘이 맞는지 확인한다.
import { SIGUNGU_AS_OF, SIGUNGU_ROWS } from './regions.data.ts';

export interface Sido {
  code: string;
  name: string;
  /** 화면용 짧은 이름 */
  short: string;
}

/** 화면 순서(수도권 → 강원 → 충청 → 경상 → 전라 → 제주) */
export const SIDO_LIST: readonly Sido[] = [
  { code: '11', name: '서울특별시', short: '서울' },
  { code: '41', name: '경기도', short: '경기' },
  { code: '28', name: '인천광역시', short: '인천' },
  { code: '51', name: '강원특별자치도', short: '강원' },
  { code: '30', name: '대전광역시', short: '대전' },
  { code: '36', name: '세종특별자치시', short: '세종' },
  { code: '43', name: '충청북도', short: '충북' },
  { code: '44', name: '충청남도', short: '충남' },
  { code: '26', name: '부산광역시', short: '부산' },
  { code: '27', name: '대구광역시', short: '대구' },
  { code: '31', name: '울산광역시', short: '울산' },
  { code: '47', name: '경상북도', short: '경북' },
  { code: '48', name: '경상남도', short: '경남' },
  { code: '12', name: '전남광주통합특별시', short: '전남광주' },
  { code: '52', name: '전북특별자치도', short: '전북' },
  { code: '50', name: '제주특별자치도', short: '제주' },
];

const SIDO_BY_CODE = new Map(SIDO_LIST.map((s) => [s.code, s]));

export interface Sigungu {
  /** 5자리 시군구 코드(상가 정보 기준) */
  code: string;
  sidoCode: string;
  /** 원천 이름(예: '마포구', '수원시 장안구') */
  name: string;
  /** 시도를 붙인 표시 이름(예: '서울 마포구'). 세종처럼 시도와 같은 이름이면 하나만 */
  label: string;
  /** 대표 좌표: 허용 업소가 가장 몰린 곳(행정 중심 아님) */
  lat: number;
  lng: number;
  /** 대표 좌표 계산에 쓴 허용 업소 수 */
  stores: number;
}

export const SIGUNGU_DATA_AS_OF = SIGUNGU_AS_OF;

export const SIGUNGU_LIST: readonly Sigungu[] = SIGUNGU_ROWS.map(([code, name, lat, lng, stores]) => {
  const sido = SIDO_BY_CODE.get(code.slice(0, 2));
  if (!sido) throw new Error(`시도 코드 없음: ${code}`);
  const label = name === sido.name ? sido.short : `${sido.short} ${name}`;
  return { code, sidoCode: sido.code, name, label, lat, lng, stores };
});

const SIGUNGU_BY_CODE = new Map(SIGUNGU_LIST.map((s) => [s.code, s]));

export function sidoOf(code: string): Sido | undefined {
  return SIDO_BY_CODE.get(code.slice(0, 2));
}

export function getSigungu(code: string): Sigungu | undefined {
  return SIGUNGU_BY_CODE.get(code);
}

export function sigunguOfSido(sidoCode: string): Sigungu[] {
  return SIGUNGU_LIST.filter((s) => s.sidoCode === sidoCode);
}

const norm = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/**
 * 이름 검색. 공백을 무시하고, 시도 짧은 이름·정식 이름을 앞에 붙여도 찾는다('서울중구', '부산 해운대').
 * 끝의 시·군·구를 빼고 쳐도 찾는다('해운대', '수원').
 */
export function searchSigungu(query: string, limit = 20): Sigungu[] {
  const q = norm(query);
  if (!q) return [];
  const hits: { s: Sigungu; rank: number }[] = [];
  for (const s of SIGUNGU_LIST) {
    const sido = SIDO_BY_CODE.get(s.sidoCode) as Sido;
    const name = norm(s.name);
    const keys = [name, norm(sido.short) + name, norm(sido.name) + name];
    let rank = -1;
    if (keys.some((k) => k === q)) rank = 0;
    else if (keys.some((k) => k.startsWith(q))) rank = 1;
    else if (keys.some((k) => k.includes(q))) rank = 2;
    else if (norm(sido.short) === q || norm(sido.name) === q) rank = 3;
    if (rank >= 0) hits.push({ s, rank });
  }
  return hits
    .sort((a, b) => a.rank - b.rank || b.s.stores - a.s.stores)
    .slice(0, limit)
    .map((h) => h.s);
}
