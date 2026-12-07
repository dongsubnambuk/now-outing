// 공공데이터포털 표준데이터 API: 전국문화축제(15013104), 전국공연행사정보(15013106).
// 근거: 데이터 페이지 요청변수·출력결과 표(2026-12-07 확인). 요청변수는 출력 필드와 같은 '값 일치' 조건뿐이다.
//   반경·기간 검색이 없어 전국 전체를 페이지로 받아 DB에서 거른다(ADR-028). 페이지 최대 1,000건, 개발계정 일 10,000건.
// - 인증키는 쿼리 serviceKey로만 보낸다. URL을 로그·오류 메시지에 넣지 않는다.
// - 정상 응답의 JSON 중첩 구조는 문서에 없다. 상가 API와 같은 해석기(header/body, response 감싸기, items.item)를 쓴다.
//   게이트웨이 오류(미등록 키 HTTP 403 JSON, 코드 30)는 가짜 키 실호출로 확인했다(2026-12-07).
// - 저장 범위는 ADR-025 그대로다. 축제내용·행사내용·전화번호·할인·유의사항 같은 필드는 레코드로 옮기지 않는다.
import { parseRadiusResponse } from './commercial-api.ts';
import type { StandardKind } from './standard-events.ts';

export const STD_API_BASE = 'https://api.data.go.kr/openapi';
export const STD_API_PATH: Record<StandardKind, string> = {
  festival: 'tn_pubr_public_cltur_fstvl_api',
  event: 'tn_pubr_public_pblprfr_event_info_api',
};
export const STD_PAGE_MAX = 1000;
/** 2026-09 기준 축제 1,390건·공연행사 10,790건. 3만 건(30쪽)을 넘으면 원천 이상으로 보고 멈춘다 */
export const STD_MAX_PAGES = 30;

/** 인증키가 들어간 URL. 반환값을 로그·오류 메시지에 넣지 않는다 */
export function stdApiUrl(
  kind: StandardKind,
  pageNo: number,
  serviceKey: string,
  base = STD_API_BASE,
  numOfRows = STD_PAGE_MAX,
): string {
  const p = new URLSearchParams({
    pageNo: String(pageNo),
    numOfRows: String(Math.min(numOfRows, STD_PAGE_MAX)),
    type: 'json',
  });
  return `${base}/${STD_API_PATH[kind]}?${p.toString()}&serviceKey=${encodeURIComponent(serviceKey)}`;
}

const COMMON: Record<string, string> = {
  rdnmadr: '소재지도로명주소',
  lnmadr: '소재지지번주소',
  latitude: '위도',
  longitude: '경도',
  referenceDate: '데이터기준일자',
  instt_code: '제공기관코드',
  insttCode: '제공기관코드',
  instt_nm: '제공기관명',
  insttNm: '제공기관명',
  homepageUrl: '홈페이지주소',
  auspcInsttNm: '주최기관명',
};

/** 영문 출력 항목 → 파일 머리글(국문). 저장하는 열만 옮긴다 */
const API_TO_FILE: Record<StandardKind, Record<string, string>> = {
  festival: {
    ...COMMON,
    fstvlNm: '축제명',
    opar: '개최장소',
    fstvlStartDate: '축제시작일자',
    fstvlEndDate: '축제종료일자',
  },
  event: {
    ...COMMON,
    eventNm: '행사명',
    opar: '장소',
    eventStartDate: '행사시작일자',
    eventEndDate: '행사종료일자',
    eventStartTime: '행사시작시각',
    eventEndTime: '행사종료시각',
    chrgeInfo: '요금정보',
    admfee: '관람요금',
  },
};

function str(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

export function stdItemToRecord(kind: StandardKind, item: Record<string, unknown>): Record<string, string> {
  const rec: Record<string, string> = {};
  for (const [api, file] of Object.entries(API_TO_FILE[kind])) {
    const v = str(item[api]);
    // instt_code와 insttCode처럼 같은 열로 가는 키가 둘이면 값이 있는 쪽을 쓴다
    if (v || rec[file] === undefined) rec[file] = v;
  }
  return rec;
}

export type StdFetchResult =
  | { ok: true; records: Record<string, string>[]; totalCount: number; apiCalls: number }
  /** code: NETWORK, HTTP_5xx, GATEWAY_xx, PROVIDER_xx, MALFORMED, INCOMPLETE, TOO_MANY_PAGES. 키·URL 없음 */
  | { ok: false; code: string; apiCalls: number };

export interface StdFetchDeps {
  fetchText: (url: string) => Promise<{ status: number; text: string }>;
  serviceKey: string;
  baseUrl?: string;
  numOfRows?: number;
  maxPages?: number;
}

/** 한 데이터셋 전체를 페이지로 받는다. 끝까지 받지 못하면 실패로 돌려준다(부분 스냅샷으로 비활성하지 않게) */
export async function fetchAllStandard(kind: StandardKind, deps: StdFetchDeps): Promise<StdFetchResult> {
  const rows = Math.min(deps.numOfRows ?? STD_PAGE_MAX, STD_PAGE_MAX);
  const maxPages = deps.maxPages ?? STD_MAX_PAGES;
  const records: Record<string, string>[] = [];
  let totalCount: number | null = null;
  let apiCalls = 0;

  for (let pageNo = 1; ; pageNo++) {
    if (pageNo > maxPages) return { ok: false, code: 'TOO_MANY_PAGES', apiCalls };
    let res: { status: number; text: string };
    try {
      apiCalls++;
      res = await deps.fetchText(stdApiUrl(kind, pageNo, deps.serviceKey, deps.baseUrl, rows));
    } catch {
      return { ok: false, code: 'NETWORK', apiCalls };
    }
    if (res.status >= 500) return { ok: false, code: `HTTP_${res.status}`, apiCalls };
    const page = parseRadiusResponse(res.text);
    if ('kind' in page) {
      // 첫 쪽부터 데이터 없음이면 빈 데이터셋이다. 중간 쪽이면 원천이 바뀐 것이다
      if (page.kind === 'NO_DATA') {
        if (pageNo === 1) return { ok: true, records, totalCount: 0, apiCalls };
        return { ok: false, code: 'INCOMPLETE', apiCalls };
      }
      return {
        ok: false,
        code: page.kind === 'MALFORMED' ? 'MALFORMED' : `${page.kind}_${page.code || 'UNKNOWN'}`,
        apiCalls,
      };
    }
    if (totalCount === null) totalCount = page.totalCount;
    else if (page.totalCount !== totalCount) return { ok: false, code: 'INCOMPLETE', apiCalls };
    for (const item of page.items) records.push(stdItemToRecord(kind, item));
    if (records.length >= totalCount) break;
    if (page.items.length === 0) return { ok: false, code: 'INCOMPLETE', apiCalls };
  }
  if (records.length !== totalCount) return { ok: false, code: 'INCOMPLETE', apiCalls };
  return { ok: true, records, totalCount, apiCalls };
}
