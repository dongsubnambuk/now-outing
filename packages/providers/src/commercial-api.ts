// 소상공인시장진흥공단 상가(상권)정보 OpenAPI(15012005) 반경 조회(storeListInRadius)와 조회 격자.
// 근거: 상가 OpenAPI 활용가이드(2026-08-05판) 10) 반경내 상가업소 조회, 포털 Swagger.
// - 인증키는 쿼리 serviceKey로만 받는다(헤더는 '키 없음' 처리, docs/15 실측). URL을 로그에 남기지 않는다.
// - radius 최대 2,000m, numOfRows 최대 1,000, 30 tps. type=json.
// - JSON 응답 구조는 실키로 확인했다(2026-12-07, ADR-027): header/body, body.items 배열, 좌표는 숫자,
//   데이터 없음은 resultCode '03' + 빈 body. 문서에 있는 다른 형태(response 감싸기, items.item)도 계속 받는다.
import type { NormalizedStore, StoreRejected } from './commercial-stores.ts';
import { normalizeStoreRecord } from './commercial-stores.ts';

export const COMMERCIAL_API_BASE = 'https://apis.data.go.kr/B553077/api/open/sdsc2';
export const RADIUS_MAX_M = 2000;
export const PAGE_MAX = 1000;
/** 허용 목록(STORE_CLASS_MAP)에 업소가 있는 대분류. 소분류 걸러내기는 응답 후 한다 */
export const FETCH_LARGE_CLASSES = ['I2', 'R1'] as const;

export interface RadiusQuery {
  lat: number;
  lng: number;
  radiusM: number;
  largeClass: string;
  pageNo: number;
  numOfRows?: number;
}

/** 인증키가 들어간 URL. 반환값을 로그·오류 메시지에 넣지 않는다 */
export function radiusUrl(q: RadiusQuery, serviceKey: string, base = COMMERCIAL_API_BASE): string {
  if (q.radiusM < 1 || q.radiusM > RADIUS_MAX_M) throw new Error('radius 범위 오류');
  const p = new URLSearchParams({
    radius: String(Math.round(q.radiusM)),
    cx: q.lng.toFixed(7),
    cy: q.lat.toFixed(7),
    indsLclsCd: q.largeClass,
    numOfRows: String(Math.min(q.numOfRows ?? PAGE_MAX, PAGE_MAX)),
    pageNo: String(q.pageNo),
    type: 'json',
  });
  // 포털 Decoding 키를 받아 한 번만 인코딩한다
  return `${base}/storeListInRadius?${p.toString()}&serviceKey=${encodeURIComponent(serviceKey)}`;
}

export interface RadiusPage {
  resultCode: string;
  resultMsg: string;
  totalCount: number;
  /** 기준년월(YYYYMM) */
  stdrYm: string | null;
  items: Record<string, unknown>[];
}

export type ApiFailure =
  | { kind: 'NO_DATA' }
  /** 포털 게이트웨이 오류(키 미등록·한도 초과 등). 메시지 원문만, 키는 들어 있지 않다 */
  | { kind: 'GATEWAY'; code: string; message: string }
  | { kind: 'PROVIDER'; code: string; message: string }
  | { kind: 'MALFORMED'; message: string };

function obj(v: unknown): Record<string, unknown> | undefined {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '';
}

/**
 * 응답 본문(텍스트) 해석. 게이트웨이 오류는 XML(OpenAPI_ServiceResponse)로 오는 경우가 많아 먼저 본다.
 * 제공처 결과코드 '00'만 성공, '03'은 데이터 없음으로 본다(공공데이터포털 공통 코드 관례. 실호출 확인 필요).
 */
export function parseRadiusResponse(text: string): RadiusPage | ApiFailure {
  const trimmed = text.trim();
  if (trimmed.startsWith('<')) {
    const reason = /<returnAuthMsg>([^<]*)<\/returnAuthMsg>/.exec(trimmed)?.[1];
    const code = /<returnReasonCode>([^<]*)<\/returnReasonCode>/.exec(trimmed)?.[1];
    if (reason || code) return { kind: 'GATEWAY', code: code ?? '', message: reason ?? '' };
    const rc = /<resultCode>([^<]*)<\/resultCode>/.exec(trimmed)?.[1];
    if (rc === '03') return { kind: 'NO_DATA' };
    return { kind: 'MALFORMED', message: 'JSON 대신 XML 응답' };
  }
  let json: unknown;
  try {
    json = JSON.parse(trimmed);
  } catch {
    return { kind: 'MALFORMED', message: 'JSON 해석 실패' };
  }
  const root = obj(json) ?? {};
  // type=json이면 게이트웨이 오류도 JSON으로 온다(2026-12-07 실측: 미등록 키 → HTTP 403, cmmMsgHeader.returnReasonCode '30')
  const gateway = obj(obj(root.OpenAPI_ServiceResponse)?.cmmMsgHeader);
  if (gateway) {
    return {
      kind: 'GATEWAY',
      code: str(gateway.returnReasonCode),
      message: str(gateway.returnAuthMsg ?? gateway.errMsg),
    };
  }
  const response = obj(root.response) ?? root;
  const header = obj(response.header) ?? response;
  const body = obj(response.body) ?? response;
  const resultCode = str(header.resultCode);
  const resultMsg = str(header.resultMsg);
  if (resultCode === '03') return { kind: 'NO_DATA' };
  if (resultCode !== '00') {
    return resultCode
      ? { kind: 'PROVIDER', code: resultCode, message: resultMsg }
      : { kind: 'MALFORMED', message: 'resultCode 없음' };
  }
  const rawItems = body.items;
  const list = Array.isArray(rawItems)
    ? rawItems
    : Array.isArray(obj(rawItems)?.item)
      ? (obj(rawItems)?.item as unknown[])
      : obj(obj(rawItems)?.item)
        ? [obj(rawItems)?.item]
        : rawItems === undefined || rawItems === '' || rawItems === null
          ? []
          : null;
  if (list === null) return { kind: 'MALFORMED', message: 'items 형식' };
  const totalCount = Number(str(body.totalCount) || '0');
  if (!Number.isFinite(totalCount) || totalCount < 0) return { kind: 'MALFORMED', message: 'totalCount' };
  const stdrYm = str(header.stdrYm ?? body.stdrYm);
  return {
    resultCode,
    resultMsg,
    totalCount,
    stdrYm: /^\d{6}$/.test(stdrYm) ? stdrYm : null,
    items: list.map((x) => obj(x) ?? {}),
  };
}

/** API 항목(영문 키)을 파일 열 이름(국문 키)으로 바꿔 파일 정규화(normalizeStoreRecord)를 그대로 쓴다 */
const API_TO_FILE: Record<string, string> = {
  bizesId: '상가업소번호',
  bizesNm: '상호명',
  brchNm: '지점명',
  indsSclsCd: '상권업종소분류코드',
  indsSclsNm: '상권업종소분류명',
  ctprvnCd: '시도코드',
  rdnmAdr: '도로명주소',
  lnoAdr: '지번주소',
  flrNo: '층정보',
  lon: '경도',
  lat: '위도',
};

export function apiItemToRecord(item: Record<string, unknown>): Record<string, string> {
  const rec: Record<string, string> = {};
  for (const [api, file] of Object.entries(API_TO_FILE)) rec[file] = str(item[api]);
  return rec;
}

export function normalizeApiItem(
  item: Record<string, unknown>,
  index: number,
  seen: Set<string>,
): NormalizedStore | StoreRejected | 'SKIPPED' {
  return normalizeStoreRecord(apiItemToRecord(item), index, seen);
}

/** 기준년월 YYYYMM → 그 달 말일(YYYY-MM-DD). 파일(…_20260930)과 같은 기준일 표기 */
export function stdrYmToDate(ym: string | null): string | null {
  if (!ym || !/^\d{6}$/.test(ym)) return null;
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(4));
  if (m < 1 || m > 12) return null;
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

// 조회 격자 ------------------------------------------------------------------
// 약 2.5km 정사각 셀. 셀마다 중심에서 반경(셀 반대각선 + 여유) 한 번으로 덮고, 셀 안 업소만 그 셀에 저장한다.
// 셀 ID는 좌표만으로 정해진다(서버·클라이언트 어디서 계산해도 같다).

export const CELL_SIZE_M = 2500;
const M_PER_DEG_LAT = 111_320;
const REF_LAT = 36;
export const CELL_LAT_STEP = CELL_SIZE_M / M_PER_DEG_LAT;
export const CELL_LNG_STEP = CELL_SIZE_M / (M_PER_DEG_LAT * Math.cos((REF_LAT * Math.PI) / 180));
const CELL_PREFIX = 'g2500';

export interface Cell {
  id: string;
  iy: number;
  ix: number;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
  centerLat: number;
  centerLng: number;
  /** 셀 전체를 덮는 조회 반경(m, 2,000 이하) */
  fetchRadiusM: number;
}

function metersPerDegLng(lat: number): number {
  return M_PER_DEG_LAT * Math.cos((lat * Math.PI) / 180);
}

export function cellAt(iy: number, ix: number): Cell {
  const minLat = iy * CELL_LAT_STEP;
  const minLng = ix * CELL_LNG_STEP;
  const maxLat = minLat + CELL_LAT_STEP;
  const maxLng = minLng + CELL_LNG_STEP;
  const centerLat = (minLat + maxLat) / 2;
  const centerLng = (minLng + maxLng) / 2;
  // 남쪽 변이 더 넓다(경도 1도 거리가 더 길다). 넓은 쪽 기준 반대각선 + 50m
  const halfW = (CELL_LNG_STEP * metersPerDegLng(minLat)) / 2;
  const halfH = CELL_SIZE_M / 2;
  const fetchRadiusM = Math.min(RADIUS_MAX_M, Math.ceil(Math.hypot(halfW, halfH) + 50));
  return {
    id: `${CELL_PREFIX}:${iy}:${ix}`,
    iy,
    ix,
    minLat,
    maxLat,
    minLng,
    maxLng,
    centerLat,
    centerLng,
    fetchRadiusM,
  };
}

export function cellOf(lat: number, lng: number): Cell {
  return cellAt(Math.floor(lat / CELL_LAT_STEP), Math.floor(lng / CELL_LNG_STEP));
}

export function cellFromId(id: string): Cell | null {
  const m = /^g2500:(-?\d+):(-?\d+)$/.exec(id);
  return m ? cellAt(Number(m[1]), Number(m[2])) : null;
}

export function inCell(cell: Cell, lat: number, lng: number): boolean {
  return lat >= cell.minLat && lat < cell.maxLat && lng >= cell.minLng && lng < cell.maxLng;
}

/** 원(중심·반경)과 겹치는 셀. 등장방형 근사(국내 범위·수 km 반경에서 오차 수 m) */
export function cellsCovering(lat: number, lng: number, radiusM: number): Cell[] {
  const dLat = radiusM / M_PER_DEG_LAT;
  const dLng = radiusM / metersPerDegLng(lat);
  const out: Cell[] = [];
  for (let iy = Math.floor((lat - dLat) / CELL_LAT_STEP); iy <= Math.floor((lat + dLat) / CELL_LAT_STEP); iy++) {
    for (let ix = Math.floor((lng - dLng) / CELL_LNG_STEP); ix <= Math.floor((lng + dLng) / CELL_LNG_STEP); ix++) {
      const c = cellAt(iy, ix);
      const nearLat = Math.min(Math.max(lat, c.minLat), c.maxLat);
      const nearLng = Math.min(Math.max(lng, c.minLng), c.maxLng);
      const dy = (nearLat - lat) * M_PER_DEG_LAT;
      const dx = (nearLng - lng) * metersPerDegLng(lat);
      if (Math.hypot(dx, dy) <= radiusM) out.push(c);
    }
  }
  return out;
}
