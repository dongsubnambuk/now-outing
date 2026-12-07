// [가상] 상가 OpenAPI 반경 조회 응답. 업소·주소는 실제가 아니다.
// 구조와 자료형은 실키 점검(`pnpm probe:sbiz`, 2026-12-07, 사용자 PC)에서 확인한 형태를 따른다:
//   { header: { description, columns[39], stdrYm, resultCode, resultMsg }, body: { items[], numOfRows, pageNo, totalCount } }
//   항목의 lon·lat·lnoMnno·bldMnno는 숫자, 나머지는 문자열. 숫자 필드는 number.
// 다른 형태(response 감싸기, items.item)는 문서상 가능성 때문에 파서가 계속 받는다.

export function apiItem(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    bizesId: 'MA0000000000000101',
    bizesNm: '[가상] API 카페',
    brchNm: '',
    indsLclsCd: 'I2',
    indsLclsNm: '음식',
    indsMclsCd: 'I212',
    indsMclsNm: '비알코올',
    indsSclsCd: 'I21201',
    indsSclsNm: '카페',
    ctprvnCd: '31',
    ctprvnNm: '울산광역시',
    rdnmAdr: '울산광역시 남구 가상로 101',
    lnoAdr: '울산광역시 남구 가상동 101',
    flrNo: '2',
    lon: 129.3114,
    lat: 35.5384,
    ...over,
  };
}

export function apiPage(items: Record<string, unknown>[], totalCount = items.length, stdrYm = '202609'): string {
  return JSON.stringify({
    header: {
      description: '소상공인시장진흥공단 반경내 상가업소정보',
      stdrYm,
      resultCode: '00',
      resultMsg: 'NORMAL SERVICE',
    },
    body: { items, numOfRows: 1000, pageNo: 1, totalCount },
  });
}

export const GATEWAY_LIMIT_XML = `<OpenAPI_ServiceResponse><cmmMsgHeader><errMsg>SERVICE ERROR</errMsg><returnAuthMsg>LIMITED_NUMBER_OF_SERVICE_REQUESTS_EXCEEDS_ERROR</returnAuthMsg><returnReasonCode>22</returnReasonCode></cmmMsgHeader></OpenAPI_ServiceResponse>`;

/** 실측(2026-12-07, 가짜 키 'INVALID_PROBE', type=json): HTTP 403 + 아래 본문. 키 값은 응답에 없다 */
export const GATEWAY_KEY_JSON = JSON.stringify({
  OpenAPI_ServiceResponse: {
    cmmMsgHeader: {
      errMsg: 'SERVICE_KEY_IS_NOT_REGISTERED_ERROR',
      returnAuthMsg: '등록되지 않은 서비스키',
      returnReasonCode: '30',
    },
  },
});

/** 실측 형태(2026-12-07, 바다 위 좌표): HTTP 200, header에 stdrYm 없음, body는 빈 객체.
 *  파서가 NO_DATA로 판정했으므로 resultCode는 '03'이다. resultMsg 값은 점검 CLI가 출력하지 않아 아래는 자리값이다 */
export const NO_DATA_JSON = JSON.stringify({
  header: {
    description: '소상공인시장진흥공단 반경내 상가업소정보',
    columns: ['상가업소번호'],
    resultCode: '03',
    resultMsg: '-',
  },
  body: {},
});
