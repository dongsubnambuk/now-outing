// 광역자치단체 코드표. 출처: 소상공인시장진흥공단 상가(상권)정보 OpenAPI 활용가이드(2026-08-05판)
// '참조. 행정구역 코드 — 2026년 7월 기준'. 2026-07-01 광주광역시와 전라남도가 전남광주통합특별시로 통합됐다.
// 코드 체계는 제공처마다 다를 수 있다(TourAPI는 법정동 코드 lDongRegnCd). 제공처별 매핑은 실호출로 확인한다.

export type SidoCode =
  | '11'
  | '12'
  | '26'
  | '27'
  | '28'
  | '30'
  | '31'
  | '36'
  | '41'
  | '43'
  | '44'
  | '47'
  | '48'
  | '50'
  | '51'
  | '52';

export interface Sido {
  code: SidoCode;
  name: string;
  /** 주소 첫 어절로 나올 수 있는 이름. 통합·명칭 변경 이전 이름을 포함한다 */
  aliases: readonly string[];
}

export const SIDO_AS_OF = '2026-07';

export const SIDO: readonly Sido[] = [
  { code: '11', name: '서울특별시', aliases: ['서울특별시', '서울시', '서울'] },
  {
    code: '12',
    name: '전남광주통합특별시',
    aliases: ['전남광주통합특별시', '광주특별시', '광주광역시', '광주시', '광주', '전라남도', '전남'],
  },
  { code: '26', name: '부산광역시', aliases: ['부산광역시', '부산시', '부산'] },
  { code: '27', name: '대구광역시', aliases: ['대구광역시', '대구시', '대구'] },
  { code: '28', name: '인천광역시', aliases: ['인천광역시', '인천시', '인천'] },
  { code: '30', name: '대전광역시', aliases: ['대전광역시', '대전시', '대전'] },
  { code: '31', name: '울산광역시', aliases: ['울산광역시', '울산시', '울산'] },
  { code: '36', name: '세종특별자치시', aliases: ['세종특별자치시', '세종시', '세종'] },
  { code: '41', name: '경기도', aliases: ['경기도', '경기'] },
  { code: '43', name: '충청북도', aliases: ['충청북도', '충북'] },
  { code: '44', name: '충청남도', aliases: ['충청남도', '충남'] },
  { code: '47', name: '경상북도', aliases: ['경상북도', '경북'] },
  { code: '48', name: '경상남도', aliases: ['경상남도', '경남'] },
  { code: '50', name: '제주특별자치도', aliases: ['제주특별자치도', '제주도', '제주'] },
  { code: '51', name: '강원특별자치도', aliases: ['강원특별자치도', '강원도', '강원'] },
  { code: '52', name: '전북특별자치도', aliases: ['전북특별자치도', '전라북도', '전북'] },
];

/** 통합·명칭 변경 이전 이름. 주소에 남아 있으면 원천 데이터가 갱신되지 않은 것이다 */
export const LEGACY_NAMES: ReadonlySet<string> = new Set([
  '광주광역시',
  '광주시',
  '광주',
  '전라남도',
  '전남',
  '강원도',
  '전라북도',
]);

const byAlias = new Map<string, Sido>();
for (const s of SIDO) for (const a of s.aliases) byAlias.set(a, s);

export interface SidoMatch {
  sido: Sido;
  /** 주소 첫 어절 그대로 */
  token: string;
  legacy: boolean;
}

/**
 * 주소 첫 어절로 시도를 찾는다. 경기도 광주시는 첫 어절이 '경기도'라 충돌하지 않는다.
 * 첫 어절이 '광주시'·'광주'인 주소는 경기도 광주시일 수 있어 모호하다. 이 경우 ambiguous로 돌려준다.
 */
export function matchSido(address: string | undefined): SidoMatch | 'ambiguous' | undefined {
  const token = address?.trim().split(/\s+/)[0];
  if (!token) return undefined;
  if (token === '광주시' || token === '광주') return 'ambiguous';
  const sido = byAlias.get(token);
  if (!sido) return undefined;
  return { sido, token, legacy: LEGACY_NAMES.has(token) };
}
