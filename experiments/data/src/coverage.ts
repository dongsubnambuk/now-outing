// 공공데이터 표준데이터(전국문화축제·전국공연행사정보) 시도별 커버리지 집계. 순수 함수만 둔다.
import { matchSido, SIDO, type SidoCode } from './regions.ts';

export type Kind = 'festival' | 'event';

interface Columns {
  name: string;
  start: string;
  end: string;
  startTime?: string;
  /** 유료/무료/혼합 구분값 */
  feeLabel?: string;
  /** 자유 텍스트 금액(예: '전석 10000원', '협의중'). 정수 KRW로 바로 변환하지 않는다 */
  feeText?: string;
  booking?: string;
}

export const COLUMNS: Record<Kind, Columns> = {
  festival: { name: '축제명', start: '축제시작일자', end: '축제종료일자' },
  event: {
    name: '행사명',
    start: '행사시작일자',
    end: '행사종료일자',
    startTime: '행사시작시각',
    feeLabel: '요금정보',
    feeText: '관람요금',
    booking: '예매정보',
  },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const FEE_LABELS: ReadonlySet<string> = new Set(['유료', '무료', '혼합']);

/** 대한민국 대략적 경위도 범위(도서 포함). 정밀 경계 검사가 아니다 */
export function coordStatus(latRaw: string, lonRaw: string): 'valid' | 'swapped' | 'missing' | 'outside' {
  if (!latRaw || !lonRaw) return 'missing';
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 'missing';
  const inKr = (a: number, o: number) => a >= 33 && a <= 38.7 && o >= 124.5 && o <= 132;
  if (inKr(lat, lon)) return 'valid';
  if (inKr(lon, lat)) return 'swapped';
  return 'outside';
}

/** 'YYYY-MM-DD' 날짜에 일수를 더한다(UTC 달력 계산, 시각 없음) */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface RegionStat {
  code: SidoCode | 'unknown';
  name: string;
  rows: number;
  /** 기준일에 진행 중이거나 앞으로 열리는 건 */
  activeOrUpcoming: number;
  /** 기준일부터 90일 안에 하루라도 열리는 건 */
  within90d: number;
  validCoord: number;
  /** 주소 첫 어절이 통합·명칭 변경 이전 이름인 건 */
  legacyAddress: number;
  /** event 전용: 시작 시각이 HH:MM 형식으로 있는 건 */
  startTimeKnown?: number;
  /** event 전용: 요금정보가 유료/무료/혼합 중 하나인 건 */
  feeLabelKnown?: number;
  /** event 전용: 관람요금 자유 텍스트가 있는 건(금액 확인 아님) */
  feeTextPresent?: number;
  /** event 전용: 예매정보 값이 있는 건 */
  bookingKnown?: number;
}

export interface CoverageReport {
  kind: Kind;
  referenceDate: string;
  totalRows: number;
  malformedRows: number;
  invalidDateRows: number;
  /** 이름·시작일·종료일·주소가 모두 같은 행의 중복 수(첫 행 제외) */
  duplicateRows: number;
  coord: Record<'valid' | 'swapped' | 'missing' | 'outside', number>;
  regionBasis: Record<'roadAddress' | 'lotAddress' | 'provider' | 'ambiguous' | 'unmatched', number>;
  dataReferenceDate: { min: string | null; max: string | null };
  regions: RegionStat[];
}

export function summarize(
  kind: Kind,
  records: Record<string, string>[],
  referenceDate: string,
  malformedRows = 0,
): CoverageReport {
  if (!DATE.test(referenceDate)) throw new Error(`기준일 형식 오류: ${referenceDate}`);
  const col = COLUMNS[kind];
  const horizon = addDays(referenceDate, 90);
  const blank = (code: RegionStat['code'], name: string): RegionStat => ({
    code,
    name,
    rows: 0,
    activeOrUpcoming: 0,
    within90d: 0,
    validCoord: 0,
    legacyAddress: 0,
    ...(kind === 'event' ? { startTimeKnown: 0, feeLabelKnown: 0, feeTextPresent: 0, bookingKnown: 0 } : {}),
  });
  const stats = new Map<RegionStat['code'], RegionStat>(SIDO.map((s) => [s.code, blank(s.code, s.name)]));
  stats.set('unknown', blank('unknown', '시도 판별 불가'));

  const report: CoverageReport = {
    kind,
    referenceDate,
    totalRows: records.length,
    malformedRows,
    invalidDateRows: 0,
    duplicateRows: 0,
    coord: { valid: 0, swapped: 0, missing: 0, outside: 0 },
    regionBasis: { roadAddress: 0, lotAddress: 0, provider: 0, ambiguous: 0, unmatched: 0 },
    dataReferenceDate: { min: null, max: null },
    regions: [],
  };
  const seen = new Set<string>();

  for (const r of records) {
    const road = r.소재지도로명주소;
    const lot = r.소재지지번주소;
    const provider = r.제공기관명;
    let basis: keyof CoverageReport['regionBasis'] = 'unmatched';
    let match = matchSido(road);
    if (match && match !== 'ambiguous') basis = 'roadAddress';
    else {
      const m2 = matchSido(lot);
      if (m2 && m2 !== 'ambiguous') {
        match = m2;
        basis = 'lotAddress';
      } else {
        const m3 = matchSido(provider);
        if (m3 && m3 !== 'ambiguous') {
          match = m3;
          basis = 'provider';
        } else if (match === 'ambiguous' || m2 === 'ambiguous' || m3 === 'ambiguous') {
          basis = 'ambiguous';
        }
      }
    }
    report.regionBasis[basis]++;
    const resolved = match && match !== 'ambiguous' ? match : undefined;
    const st = stats.get(resolved?.sido.code ?? 'unknown');
    if (!st) continue;
    st.rows++;
    if (resolved?.legacy && basis !== 'provider') st.legacyAddress++;

    const start = r[col.start] ?? '';
    const end = r[col.end] || start;
    if (!DATE.test(start) || !DATE.test(end)) report.invalidDateRows++;
    else {
      if (end >= referenceDate) st.activeOrUpcoming++;
      if (end >= referenceDate && start <= horizon) st.within90d++;
    }

    const cs = coordStatus(r.위도 ?? '', r.경도 ?? '');
    report.coord[cs]++;
    if (cs === 'valid') st.validCoord++;

    if (kind === 'event') {
      if (col.startTime && TIME.test(r[col.startTime] ?? '')) st.startTimeKnown = (st.startTimeKnown ?? 0) + 1;
      if (col.feeLabel && FEE_LABELS.has(r[col.feeLabel] ?? '')) st.feeLabelKnown = (st.feeLabelKnown ?? 0) + 1;
      if (col.feeText && (r[col.feeText] ?? '') !== '') st.feeTextPresent = (st.feeTextPresent ?? 0) + 1;
      if (col.booking && (r[col.booking] ?? '') !== '') st.bookingKnown = (st.bookingKnown ?? 0) + 1;
    }

    const refDate = r.데이터기준일자 ?? '';
    if (DATE.test(refDate)) {
      const d = report.dataReferenceDate;
      if (d.min === null || refDate < d.min) d.min = refDate;
      if (d.max === null || refDate > d.max) d.max = refDate;
    }

    const key = [r[col.name], start, end, road || lot].map((v) => (v ?? '').replace(/\s+/g, '')).join('|');
    if (seen.has(key)) report.duplicateRows++;
    else seen.add(key);
  }
  report.regions = [...stats.values()];
  return report;
}
