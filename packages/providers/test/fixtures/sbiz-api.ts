// [가상] 상가 OpenAPI 반경 조회 응답. 필드 이름만 활용가이드(2026-08-05판)와 같다. 업소·주소는 실제가 아니다.
// JSON 중첩 구조(response.header/body.items)는 추정이다. 실키 확인 전까지 PARSER 허용 형태를 모두 시험한다.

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
    lon: '129.3114',
    lat: '35.5384',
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
