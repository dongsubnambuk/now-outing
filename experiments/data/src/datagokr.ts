// 공공데이터포털(data.go.kr) 게이트웨이 공통 처리. T02 계약 확인 결과를 코드로 옮긴 것이다.
// - 인증키는 쿼리 파라미터 serviceKey로만 받는다(헤더는 무시됨, 2026-12-04 실측).
// - 성공 응답은 { response: { header: { resultCode, resultMsg }, body } } 형태다(TourAPI 매뉴얼 v4.4).
//   상가(상권)정보 API는 response 래퍼 없이 { header, body } 형태다(PoC 및 활용가이드 예시).
// - 게이트웨이 오류는 { OpenAPI_ServiceResponse: { cmmMsgHeader: { errMsg, returnReasonCode } } } 형태로 온다.
//   HTTP 상태는 401(키 없음), 403(미등록 키)로 관측됐다. 다른 코드의 HTTP 상태는 미관측이므로 본문을 우선한다.

export type FailureAction =
  /** 일시 오류. 제한된 지수 백오프 + 지터로 재시도 */
  | 'retry'
  /** 초당 한도 초과. 속도를 낮추고 재시도 */
  | 'throttle'
  /** 일일 한도 초과. 작업을 멈추고 체크포인트에서 다음 날 재개. 부분 결과를 완료로 기록하지 않는다 */
  | 'quota'
  /** 키·권한 문제. 재시도하지 않고 즉시 실패, 운영자 확인 */
  | 'auth'
  /** 요청 형식·서비스 경로 문제. 재시도하지 않고 즉시 실패(계약 변경 의심) */
  | 'contract'
  /** 결과 없음. 실패가 아니라 빈 결과로 처리 */
  | 'empty';

/** 공식 오류 코드표(포털 'OpenAPI 에러코드 안내', 표준데이터 페이지 2026-12-04 확인) */
export const ERROR_CODES: Record<string, { name: string; action: FailureAction }> = {
  '01': { name: 'APPLICATION_ERROR', action: 'retry' },
  '02': { name: 'DB_ERROR', action: 'retry' },
  '03': { name: 'NODATA_ERROR', action: 'empty' },
  '04': { name: 'HTTP_ERROR', action: 'retry' },
  '05': { name: 'SERVICETIMEOUT_ERROR', action: 'retry' },
  '10': { name: 'INVALID_REQUEST_PARAMETER_ERROR', action: 'contract' },
  '11': { name: 'NO_MANDATORY_REQUEST_PARAMETERS_ERROR', action: 'contract' },
  '12': { name: 'NO_OPENAPI_SERVICE_ERROR', action: 'contract' },
  '20': { name: 'SERVICE_ACCESS_DENIED_ERROR', action: 'auth' },
  '21': { name: 'TEMPORARILY_DISABLE_THE_SERVICEKEY_ERROR', action: 'auth' },
  '22': { name: 'LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR', action: 'quota' },
  '23': { name: 'LIMITED_NUMBER_OF_SERVICE_REQUESTS_PER_SECOND_EXCEEDS_ERROR', action: 'throttle' },
  '29': { name: 'BLACKLIST_IP_ACCESS_ERROR', action: 'auth' },
  '30': { name: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR', action: 'auth' },
  '31': { name: 'DEADLINE_HAS_EXPIRED_ERROR', action: 'auth' },
};

const SUCCESS = new Set(['0', '00', '0000']);

export type Parsed =
  | { ok: true; totalCount: number; items: Record<string, unknown>[] }
  | { ok: false; code: string; message: string; action: FailureAction };

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function fail(code: string, message: string): Parsed {
  const known = ERROR_CODES[code];
  return { ok: false, code, message, action: known?.action ?? 'contract' };
}

/** 응답 본문(JSON)을 해석한다. 형식이 문서와 다르면 contract 실패로 돌려준다 */
export function parseResponse(json: unknown): Parsed {
  if (!isObj(json)) return fail('PARSE', '응답이 객체가 아님');
  const gw = json.OpenAPI_ServiceResponse;
  if (isObj(gw)) {
    const h = gw.cmmMsgHeader;
    if (!isObj(h)) return fail('PARSE', '게이트웨이 오류 헤더 없음');
    return fail(String(h.returnReasonCode ?? 'UNKNOWN'), String(h.errMsg ?? ''));
  }
  const root = isObj(json.response) ? json.response : json;
  const header = root.header;
  if (!isObj(header)) return fail('PARSE', 'header 없음');
  const code = String(header.resultCode ?? '');
  if (!SUCCESS.has(code)) return fail(code, String(header.resultMsg ?? ''));
  const body = root.body;
  if (!isObj(body)) return fail('PARSE', 'body 없음');
  const total = Number(body.totalCount);
  if (!Number.isInteger(total) || total < 0) return fail('PARSE', 'totalCount 오류');
  // TourAPI는 items.item, 상가 API는 items 배열. 결과 0건이면 items가 빈 문자열로 오기도 한다
  const rawItems = isObj(body.items) ? body.items.item : body.items;
  const list = Array.isArray(rawItems) ? rawItems : isObj(rawItems) ? [rawItems] : [];
  if (!list.every(isObj)) return fail('PARSE', 'item 형식 오류');
  return { ok: true, totalCount: total, items: list };
}

/** 로그·결과 파일에 URL을 남길 때 키를 지운다 */
export function redact(url: URL): string {
  const copy = new URL(url);
  for (const k of [...copy.searchParams.keys()]) {
    if (k.toLowerCase() === 'servicekey') copy.searchParams.set(k, 'REDACTED');
  }
  return copy.toString();
}

/** 재시도 대기(ms). 상한이 있는 지수 백오프 + full jitter */
export function backoffMs(attempt: number, random = Math.random, baseMs = 500, capMs = 8000): number {
  return Math.floor(random() * Math.min(capMs, baseMs * 2 ** attempt));
}
