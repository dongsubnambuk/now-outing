// 소상공인시장진흥공단 상가(상권)정보 파일(15083033) 정규화. 상시 장소(카페·음식점·놀거리) 발견용.
// 저장 범위(ADR-026): 업종 허용 목록에 든 업소의 사실 필드만. 상가업소번호, 상호명·지점명, 업종 소분류, 주소, 좌표, 시도 코드, 층.
// 이 파일에는 운영시간·가격·전화번호·사진·평점이 없다. 그런 값을 만들지 않는다.
// '영업 중'은 파일 기준월(분기) 시점의 등록 상태다. 지금 열려 있다는 뜻이 아니다.
import { REPLACEMENT_CHAR } from './decode.ts';
import { SIDO, type SidoCode } from './regions.ts';

export const STORES_MAPPING_VERSION = 'sbiz-stores-v1';

/** NOW 장소 분류. 상가 업종 소분류를 묶은 것이다 */
export type PlaceCategory = 'CAFE' | 'BAKERY_DESSERT' | 'RESTAURANT' | 'PUB' | 'ENTERTAINMENT' | 'SPORTS_LEISURE';

export const PLACE_CATEGORIES: readonly PlaceCategory[] = [
  'CAFE',
  'BAKERY_DESSERT',
  'RESTAURANT',
  'PUB',
  'ENTERTAINMENT',
  'SPORTS_LEISURE',
];

/**
 * 업종 소분류 → NOW 분류. 여기 없는 업종은 저장하지 않는다.
 * 제외 예: 구내식당(I20701, 일반인 이용 불가), 유흥·무도 유흥 주점(I21101·I21102), 비디오방(R10402),
 * 헬스장·수영장(회원제 위주), 독서실·스터디카페, 복권 판매, 분류가 모호한 '기타 오락관련 서비스업'(R10499).
 */
export const STORE_CLASS_MAP: Readonly<Record<string, PlaceCategory>> = {
  // 카페
  I21201: 'CAFE',
  // 빵·디저트
  I21001: 'BAKERY_DESSERT',
  I21002: 'BAKERY_DESSERT',
  I21008: 'BAKERY_DESSERT',
  // 음식점: 한식
  I20101: 'RESTAURANT',
  I20102: 'RESTAURANT',
  I20103: 'RESTAURANT',
  I20104: 'RESTAURANT',
  I20105: 'RESTAURANT',
  I20106: 'RESTAURANT',
  I20107: 'RESTAURANT',
  I20108: 'RESTAURANT',
  I20109: 'RESTAURANT',
  I20110: 'RESTAURANT',
  I20111: 'RESTAURANT',
  I20112: 'RESTAURANT',
  I20113: 'RESTAURANT',
  I20199: 'RESTAURANT',
  // 중식·일식·서양식·동남아·기타 외국식
  I20201: 'RESTAURANT',
  I20202: 'RESTAURANT',
  I20301: 'RESTAURANT',
  I20302: 'RESTAURANT',
  I20303: 'RESTAURANT',
  I20399: 'RESTAURANT',
  I20401: 'RESTAURANT',
  I20402: 'RESTAURANT',
  I20403: 'RESTAURANT',
  I20499: 'RESTAURANT',
  I20501: 'RESTAURANT',
  I20599: 'RESTAURANT',
  I20601: 'RESTAURANT',
  I20702: 'RESTAURANT',
  // 간이 음식(분식·치킨·피자·버거·샌드위치 등)
  I21003: 'RESTAURANT',
  I21004: 'RESTAURANT',
  I21005: 'RESTAURANT',
  I21006: 'RESTAURANT',
  I21007: 'RESTAURANT',
  I21099: 'RESTAURANT',
  // 주점: 요리 주점·생맥주 전문만
  I21103: 'PUB',
  I21104: 'PUB',
  // 오락
  R10404: 'ENTERTAINMENT',
  R10405: 'ENTERTAINMENT',
  R10406: 'ENTERTAINMENT',
  R10407: 'ENTERTAINMENT',
  // 스포츠·레저(일회 이용이 흔한 시설)
  R10306: 'SPORTS_LEISURE',
  R10309: 'SPORTS_LEISURE',
  R10310: 'SPORTS_LEISURE',
  R10311: 'SPORTS_LEISURE',
  R10312: 'SPORTS_LEISURE',
  R10313: 'SPORTS_LEISURE',
  R10314: 'SPORTS_LEISURE',
  R10316: 'SPORTS_LEISURE',
  R10408: 'SPORTS_LEISURE',
  R10409: 'SPORTS_LEISURE',
};

export interface NormalizedStore {
  /** 상가업소번호 */
  externalId: string;
  /** 상호명 + 지점명. 성명이 든 상호는 제공처가 가명 처리한다 */
  name: string;
  category: PlaceCategory;
  /** 업종 소분류 코드·이름(예: I21201 카페) */
  classCode: string;
  className: string;
  address: string | null;
  latitude: number;
  longitude: number;
  regionCode: SidoCode;
  /** 층 원문(예: '1', 'B1'). 없으면 null */
  floor: string | null;
}

export type StoreRejectReason =
  | 'MISSING_ID'
  | 'MISSING_NAME'
  | 'COORD_MISSING'
  | 'COORD_SWAPPED'
  | 'COORD_OUTSIDE_KR'
  | 'UNKNOWN_REGION'
  | 'DUPLICATE'
  | 'ENCODING_ERROR';

export interface StoreRejected {
  row: number;
  reason: StoreRejectReason;
  field: string;
  externalId?: string;
}

const SIDO_CODES = new Set<string>(SIDO.map((s) => s.code));

function clean(v: string | undefined, max: number): string | null {
  const s = (v ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max) : s;
}

function inKorea(lat: number, lon: number): boolean {
  return lat >= 33 && lat <= 38.7 && lon >= 124.5 && lon <= 132;
}

/**
 * 한 행을 정규화한다. 허용 목록 밖 업종이면 'SKIPPED'(격리 대상 아님).
 * 파일이 크므로(전국 275만 행) 행 단위로 부르고, 중복 검사는 호출 측이 넘긴 seen 집합으로 한다.
 */
export function normalizeStoreRecord(
  r: Record<string, string>,
  row: number,
  seen: Set<string>,
): NormalizedStore | StoreRejected | 'SKIPPED' {
  const classCode = (r.상권업종소분류코드 ?? '').trim();
  const category = STORE_CLASS_MAP[classCode];
  if (!category) return 'SKIPPED';

  const externalId = (r.상가업소번호 ?? '').trim();
  if (!/^[A-Z0-9]{8,40}$/.test(externalId)) return { row, reason: 'MISSING_ID', field: '상가업소번호' };
  const base = clean(r.상호명, 150);
  if (!base) return { row, reason: 'MISSING_NAME', field: '상호명', externalId };
  const branch = clean(r.지점명, 50);
  const name = branch && !base.includes(branch) ? `${base} ${branch}` : base;

  const lat = Number(r.위도);
  const lon = Number(r.경도);
  if (!r.위도?.trim() || !r.경도?.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { row, reason: 'COORD_MISSING', field: '위도', externalId };
  }
  if (!inKorea(lat, lon)) {
    return { row, reason: inKorea(lon, lat) ? 'COORD_SWAPPED' : 'COORD_OUTSIDE_KR', field: '위도', externalId };
  }
  const regionCode = (r.시도코드 ?? '').trim();
  if (!SIDO_CODES.has(regionCode)) return { row, reason: 'UNKNOWN_REGION', field: '시도코드', externalId };

  if (seen.has(externalId)) return { row, reason: 'DUPLICATE', field: '상가업소번호', externalId };

  const address = clean(r.도로명주소, 300) ?? clean(r.지번주소, 300);
  const className = clean(r.상권업종소분류명, 50) ?? classCode;
  const floor = clean(r.층정보, 10);
  const broken = (
    [
      ['상호명', name],
      ['도로명주소', address],
      ['상권업종소분류명', className],
    ] as const
  ).find(([, v]) => v?.includes(REPLACEMENT_CHAR));
  if (broken) return { row, reason: 'ENCODING_ERROR', field: broken[0], externalId };

  seen.add(externalId);
  return {
    externalId,
    name,
    category,
    classCode,
    className,
    address,
    latitude: lat,
    longitude: lon,
    regionCode: regionCode as SidoCode,
    floor,
  };
}

export function isRejectedStore(x: NormalizedStore | StoreRejected | 'SKIPPED'): x is StoreRejected {
  return typeof x === 'object' && 'reason' in x;
}
