// 공공데이터 표준데이터(전국문화축제표준데이터 15013104, 전국공연행사정보표준데이터 15013106) 정규화.
// 저장 범위(ADR-025): 사실 필드만. 축제내용·행사내용 같은 소개 글, 전화번호, 할인·유의사항은 읽지 않는다.
// 확인되지 않은 값은 만들지 않는다: 날짜만 있으면 시각은 null, 요금 금액은 정수로 바꾸지 않는다.
import { REPLACEMENT_CHAR } from './decode.ts';
import { matchSido, type SidoCode } from './regions.ts';

export type StandardKind = 'festival' | 'event';

export const MAPPING_VERSION = 'std-events-v1';

export type CategoryCode = 'FESTIVAL' | 'PERFORMANCE_EVENT';
export type FeeLabel = 'FREE' | 'PAID' | 'MIXED' | 'UNKNOWN';

export interface NormalizedVenue {
  /** 같은 제공기관·같은 장소명·같은 좌표면 같은 키. 표준데이터에는 장소 ID가 없어 만든 키다 */
  key: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  regionCode: SidoCode | null;
  /** 주소 첫 어절이 통합 이전 시도명(예: 전라남도) */
  legacyAddress: boolean;
}

export interface NormalizedActivity {
  /** 표준데이터에는 행사 ID가 없다. 제공기관코드 + (이름·시작일·종료일·장소) 해시로 만든다 */
  externalId: string;
  categoryCode: CategoryCode;
  title: string;
  /** Asia/Seoul 기준 날짜(YYYY-MM-DD). 날짜만 있는 행사를 자정 운영으로 해석하지 않는다 */
  eventStartDate: string;
  eventEndDate: string;
  /** 원천에 HH:MM으로 있을 때만. 회차별 시각인지 첫 회 시각인지는 원천이 구분하지 않는다 */
  localStartTime: string | null;
  localEndTime: string | null;
  feeLabel: FeeLabel;
  /** 관람요금 원문(예: '전석 10000원'). 금액 확인값이 아니다 */
  feeText: string | null;
  homepageUrl: string | null;
  organizer: string | null;
  venue: NormalizedVenue;
  provider: { orgCode: string; orgName: string };
  /** 데이터기준일자 */
  sourceUpdatedAt: string | null;
}

export type RejectReason =
  | 'MISSING_NAME'
  | 'MISSING_PROVIDER'
  | 'INVALID_DATE'
  | 'END_BEFORE_START'
  | 'COORD_MISSING'
  | 'COORD_SWAPPED'
  | 'COORD_OUTSIDE_KR'
  | 'DUPLICATE'
  /** 저장할 필드에 디코딩할 수 없던 글자(U+FFFD)가 있다 */
  | 'ENCODING_ERROR';

export interface Rejected {
  /** CSV 행 번호(머리글 = 1) */
  row: number;
  reason: RejectReason;
  /** 원본 값은 남기지 않는다. 어떤 열이 문제인지만 */
  field: string;
  externalId?: string;
}

export interface NormalizeResult {
  activities: NormalizedActivity[];
  rejected: Rejected[];
  /** 기준일 전에 끝난 행사(저장하지 않음, 격리 대상 아님) */
  skippedEnded: number;
}

interface Columns {
  name: string;
  venue: string;
  start: string;
  end: string;
  startTime?: string;
  endTime?: string;
  feeLabel?: string;
  feeText?: string;
}

const COLUMNS: Record<StandardKind, Columns> = {
  festival: { name: '축제명', venue: '개최장소', start: '축제시작일자', end: '축제종료일자' },
  event: {
    name: '행사명',
    venue: '장소',
    start: '행사시작일자',
    end: '행사종료일자',
    startTime: '행사시작시각',
    endTime: '행사종료시각',
    feeLabel: '요금정보',
    feeText: '관람요금',
  },
};

const CATEGORY: Record<StandardKind, CategoryCode> = { festival: 'FESTIVAL', event: 'PERFORMANCE_EVENT' };
const FEE: Record<string, FeeLabel> = { 유료: 'PAID', 무료: 'FREE', 혼합: 'MIXED' };
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function clean(v: string | undefined, max: number): string | null {
  const s = (v ?? '').replace(/\s+/g, ' ').trim();
  if (!s) return null;
  return s.length > max ? s.slice(0, max) : s;
}

/** 달력에 있는 날짜인지까지 확인한다(2026-02-30 거부) */
export function isCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** 대한민국 대략적 경위도 범위(도서 포함). 정밀 경계 검사가 아니다 */
function inKorea(lat: number, lon: number): boolean {
  return lat >= 33 && lat <= 38.7 && lon >= 124.5 && lon <= 132;
}

export function parseCoord(
  latRaw: string | undefined,
  lonRaw: string | undefined,
): { latitude: number; longitude: number } | 'COORD_MISSING' | 'COORD_SWAPPED' | 'COORD_OUTSIDE_KR' {
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!latRaw?.trim() || !lonRaw?.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) return 'COORD_MISSING';
  if (inKorea(lat, lon)) return { latitude: lat, longitude: lon };
  // 뒤바뀐 좌표는 고치지 않고 격리한다(어느 쪽이 맞는지 원천에서 확인되지 않는다)
  if (inKorea(lon, lat)) return 'COORD_SWAPPED';
  return 'COORD_OUTSIDE_KR';
}

/** 링크로 보여도 되는 http(s) 주소만. 스킴이 없고 www.로 시작하면 http://를 붙인다 */
export function safeHomepage(raw: string | undefined): string | null {
  const s = (raw ?? '').trim();
  if (!s) return null;
  const candidate = /^https?:\/\//i.test(s) ? s : /^www\./i.test(s) ? `http://${s}` : null;
  if (!candidate || candidate.length > 500) return null;
  try {
    const u = new URL(candidate);
    if ((u.protocol !== 'http:' && u.protocol !== 'https:') || u.username || u.password || !u.hostname.includes('.')) {
      return null;
    }
    return u.toString();
  } catch {
    return null;
  }
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 표준데이터 행을 정규화한다. referenceDate(Asia/Seoul 날짜) 이전에 끝난 행사는 건너뛴다.
 * 같은 파일 안 중복(같은 externalId)은 첫 행만 남기고 나머지는 DUPLICATE로 격리한다.
 */
export async function normalizeStandardEvents(
  kind: StandardKind,
  records: readonly Record<string, string>[],
  referenceDate: string,
): Promise<NormalizeResult> {
  if (!isCalendarDate(referenceDate)) throw new Error(`기준일 형식 오류: ${referenceDate}`);
  const col = COLUMNS[kind];
  const activities: NormalizedActivity[] = [];
  const rejected: Rejected[] = [];
  const seen = new Set<string>();
  let skippedEnded = 0;

  for (const [idx, r] of records.entries()) {
    const row = idx + 2;
    const title = clean(r[col.name], 200);
    if (!title) {
      rejected.push({ row, reason: 'MISSING_NAME', field: col.name });
      continue;
    }
    const orgCode = clean(r.제공기관코드, 20);
    const orgName = clean(r.제공기관명, 100);
    if (!orgCode || !orgName) {
      rejected.push({ row, reason: 'MISSING_PROVIDER', field: '제공기관코드' });
      continue;
    }
    const start = (r[col.start] ?? '').trim();
    const end = (r[col.end] ?? '').trim();
    if (!isCalendarDate(start) || !isCalendarDate(end)) {
      rejected.push({ row, reason: 'INVALID_DATE', field: isCalendarDate(start) ? col.end : col.start });
      continue;
    }
    if (end < start) {
      rejected.push({ row, reason: 'END_BEFORE_START', field: col.end });
      continue;
    }
    if (end < referenceDate) {
      skippedEnded++;
      continue;
    }
    const coord = parseCoord(r.위도, r.경도);
    if (typeof coord === 'string') {
      rejected.push({ row, reason: coord, field: '위도' });
      continue;
    }

    const venueName = clean(r[col.venue], 200) ?? title;
    const address = clean(r.소재지도로명주소, 300) ?? clean(r.소재지지번주소, 300);
    const sido = matchSido(address ?? undefined);
    const venueKey = `${orgCode}:${(
      await sha256Hex([venueName, coord.latitude.toFixed(5), coord.longitude.toFixed(5)].join('|'))
    ).slice(0, 24)}`;
    const externalId = `${orgCode}:${(await sha256Hex([title, start, end, venueName].join('|'))).slice(0, 24)}`;

    if (seen.has(externalId)) {
      rejected.push({ row, reason: 'DUPLICATE', field: col.name, externalId });
      continue;
    }
    seen.add(externalId);

    const startTime = col.startTime ? (r[col.startTime] ?? '').trim() : '';
    const endTime = col.endTime ? (r[col.endTime] ?? '').trim() : '';
    const referenceUpdated = (r.데이터기준일자 ?? '').trim();
    const feeText = col.feeText ? clean(r[col.feeText], 200) : null;
    const organizer = clean(r.주최기관명, 100);
    const brokenField = (
      [
        [col.name, title],
        [col.venue, venueName],
        ['소재지도로명주소', address],
        ['주최기관명', organizer],
        [col.feeText ?? '', feeText],
        ['제공기관명', orgName],
      ] as const
    ).find(([, v]) => v?.includes(REPLACEMENT_CHAR));
    if (brokenField) {
      seen.delete(externalId);
      rejected.push({ row, reason: 'ENCODING_ERROR', field: brokenField[0], externalId });
      continue;
    }

    activities.push({
      externalId,
      categoryCode: CATEGORY[kind],
      title,
      eventStartDate: start,
      eventEndDate: end,
      localStartTime: TIME.test(startTime) ? startTime : null,
      localEndTime: TIME.test(endTime) ? endTime : null,
      feeLabel: col.feeLabel ? (FEE[(r[col.feeLabel] ?? '').trim()] ?? 'UNKNOWN') : 'UNKNOWN',
      feeText,
      homepageUrl: safeHomepage(r.홈페이지주소),
      organizer,
      venue: {
        key: venueKey,
        name: venueName,
        address,
        latitude: coord.latitude,
        longitude: coord.longitude,
        regionCode: sido && sido !== 'ambiguous' ? sido.sido.code : null,
        legacyAddress: Boolean(sido && sido !== 'ambiguous' && sido.legacy),
      },
      provider: { orgCode, orgName },
      sourceUpdatedAt: isCalendarDate(referenceUpdated) ? referenceUpdated : null,
    });
  }
  return { activities, rejected, skippedEnded };
}
