# 15. 데이터 제공처 계약 확인(T02)과 전국 커버리지 표본(T03)

기준일 2026-12-04. 근거는 공식 페이지·공식 매뉴얼·키 없이 가능한 실측뿐이다. 인증키 실호출은 아직 하지 않았다.

## 결론

1. **공공데이터 4종은 무료이고 개발계정은 자동승인이다.** 키는 쿼리 파라미터 `serviceKey`로만 전달된다. 헤더로 보내면 "키 없음"으로 처리된다(실측).
2. **TourAPI는 2026-02-10(v4.4)에 지역코드(areaCode)와 서비스분류코드를 없앴다.** 지역 필터는 법정동 코드(`lDongRegnCd`, `lDongSignguCd`), 분류는 신분류체계(`lclsSystm1~3`)로 바뀌었다. 이전 PoC 설계와 문서 예시는 이 변경을 반영하지 않았다.
3. **2026-07-01부터 광역자치단체는 16개다.** 광주광역시와 전라남도가 전남광주통합특별시(코드 12)로 통합됐다. ADR-022(2026-12-06 승인)로 '전국 = 현행 광역자치단체'로 정리했다.
4. **운영시간·요금은 어느 공공 API에서도 구조화되어 있지 않다.** TourAPI는 자유 텍스트("상시 개방", "연중무휴"), 공연행사는 유료/무료 구분과 자유 텍스트 금액, 상가정보는 필드 자체가 없다. 확정 코스에 쓰려면 원문 표시 + 미확인 처리 원칙을 지켜야 한다.
5. **TMAP 응답은 저장 후 24시간 이상 쓸 수 없다.** 무료 한도는 보행자·자동차 경로 각 일 1,000건, 경로 매트릭스 일 20건, 대중교통 일 10건이다. 대중교통은 무료 한도만으로 서비스 검증이 어렵다.
6. **표준데이터(축제·공연행사)는 키 없이 파일로 받을 수 있어 T03 일부를 실측했다.** 축제 1,390건 중 기준일에 진행 중이거나 예정인 것은 31건, 공연행사 10,790건 중 186건이다. 대전·세종은 둘 다 0건이다. 축제·행사만으로는 전국 발견 기능을 채울 수 없다.

## 1. 제공처별 계약

| 항목 | TourAPI 국문 관광정보(KorService2) | 상가(상권)정보 | 전국문화축제 표준 | 전국공연행사 표준 |
|---|---|---|---|---|
| 제공 | 한국관광공사 | 소상공인시장진흥공단 | 문화체육관광부(한국관광공사·지자체) | 문화체육관광부(지자체 등) |
| 비용 | 무료 | 무료 | 무료 | 무료 |
| 승인 | 개발 자동(신청 후 약 10분), 운영 심의(1~3일) | 개발·운영 자동 | 개발·운영 자동 | 개발·운영 자동 |
| 개발 트래픽 | 오퍼레이션별 일 1,000건 | 일 10,000건 | 일 10,000건 | 일 10,000건 |
| 운영 트래픽 | 활용사례 등록 후 증가 신청 | 같음 | 같음 | 같음 |
| 이용허락범위 | 제한 없음 | 제한 없음 | 페이지에 별도 표기 없음(포털 정책 링크) | 같음 |
| 갱신 | 포털 '실시간', 매뉴얼 '일 1회' | 실시간(기준년월 `stdrYm`) | 분기. 기관 등록분을 매월 초 병합 | 분기. 같음 |
| 키 없는 경로 | 없음 | 파일 다운로드(15083033, 분기, 시도별 CSV zip) | 파일 다운로드(CSV 등) | 파일 다운로드 |
| 기본 URL | `apis.data.go.kr/B551011/KorService2` | `apis.data.go.kr/B553077/api/open/sdsc2` | `api.data.go.kr/openapi/tn_pubr_public_cltur_fstvl_api` | `api.data.go.kr/openapi/tn_pubr_public_pblprfr_event_info_api` |
| 페이지 | `numOfRows`, `pageNo` | `numOfRows` 최대 1,000 | `numOfRows` 최대 1,000 | 같음 |

출처: [TourAPI](https://www.data.go.kr/data/15101578/openapi.do), [상가정보](https://www.data.go.kr/data/15012005/openapi.do), [축제](https://www.data.go.kr/data/15013104/standard.do), [공연행사](https://www.data.go.kr/data/15013106/standard.do) 페이지와 첨부 매뉴얼(TourAPI 활용매뉴얼 v4.4, 상가 OpenAPI 활용가이드 260805).

### TourAPI 오퍼레이션과 쓸 필드

| 오퍼레이션 | 용도 | 핵심 필드 |
|---|---|---|
| `areaBasedList2` | 지역·분류 목록 | `contentid`, `contenttypeid`, `title`, `addr1`, `mapx`(경도), `mapy`(위도), `modifiedtime`, `lDongRegnCd`, `lclsSystm1~3`, `cpyrhtDivCd` |
| `locationBasedList2` | 좌표 반경 검색 | 위 + `dist`. 필수 `mapX`, `mapY`, `radius` |
| `searchFestival2` | 행사 기간 검색 | `eventstartdate`, `eventenddate`(필수 `eventStartDate`) |
| `detailCommon2` | 상세 공통 | `overview`, `homepage`, `tel` |
| `detailIntro2` | 운영·요금 | 관광타입마다 필드명이 다르다. 관광지 `usetime`·`restdate`, 문화시설 `usetimeculture`·`usefee`, 레포츠 `usetimeleports`·`usefeeleports`, 음식점 `opentimefood`·`restdatefood`. 모두 자유 텍스트 |
| `areaBasedSyncList2` | 증분 동기화 | `showflag`(1 표출, 0 비표출), `modifiedtime`, `oldContentid` |
| `ldongCode2`, `lclsSystmCode2` | 코드표 | 법정동·신분류 코드 |

- 관광타입: 12 관광지, 14 문화시설, 15 축제공연행사, 25 여행코스, 28 레포츠, 32 숙박, 38 쇼핑, 39 음식점.
- 이미지: `cpyrhtDivCd`가 Type1(출처표시) 또는 Type3(출처표시 + 변경금지). 피사체 명예훼손·기업 CI/BI 사용은 금지다. Type3 이미지는 자르기·필터 등 변형 없이 써야 한다.
- 목록 응답에는 운영시간·요금이 없다. 확인하려면 장소마다 `detailIntro2`를 1회씩 더 불러야 한다. 개발계정 일 1,000건으로는 전국 상세 적재가 불가능하다.

### 상가(상권)정보

- 업소 조회: 반경(`storeListInRadius`, 최대 2,000m), 사각형, 다각형, 행정구역(`storeListInDong`, `divId`=ctprvnCd/signguCd/adongCd), 업종(`storeListInUpjong`), 수정일 기준(`storeListByDate`, 변경 구분 `chgGb`).
- 응답: `bizesId`, `bizesNm`, `brchNm`, 업종 대·중·소분류(`indsLclsCd` 등), `ksicCd`, 행정동·법정동 코드, 주소, `lon`, `lat`. **운영시간·요금·전화 없음.**
- 업종 대분류 중 관련 있는 것: R1 예술·스포츠·여가, I2 음식점. 상호명에 성명이 있으면 가명 처리된다.
- `reqStoreModify`(업소정보 변경요청)는 외부 시스템 쓰기다. 쓰지 않는다.
- API(15012005, 2026-12-07 데이터 페이지): 이용허락범위 "제한 없음", 무료, 개발계정 일 10,000건, 개발·운영 자동승인. 운영계정은 활용사례 등록 후 트래픽 증가 신청.
- 반경 조회 요청: `radius`(최대 2,000m), `cx`(경도), `cy`(위도), `indsLclsCd`, `numOfRows`(최대 1,000), `pageNo`, `type=json`, `serviceKey`(쿼리). 30 tps.
- 게이트웨이 오류(실호출, 가짜 키): HTTP 403, `type=json`이면 JSON `{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"errMsg","returnAuthMsg","returnReasonCode"}}}`. 미등록 키 코드 30.
- 실키 확인(2026-12-07, 사용자 PC `pnpm probe:sbiz`): 정상 응답은 `{header:{description, columns[39], stdrYm, resultCode, resultMsg}, body:{items[], numOfRows, pageNo, totalCount}}`. 항목 39개 필드, `lon`·`lat`·`lnoMnno`·`bldMnno`·`numOfRows`·`pageNo`·`totalCount`는 숫자. 데이터 없음은 HTTP 200, resultCode '03', `body` 빈 객체, `stdrYm` 없음. 서울시청 반경 300m 음식(I2) totalCount 272, 기준년월 202609(파일 2026-09-30과 같음). 5건 정규화: 음식점 3, 주점 1, 허용 목록 밖 1, 격리 0. 파서는 문서상 다른 형태(`response.header/body`, `items.item`)도 계속 받는다(ADR-027).
- 파일 경로(T06b, 2026-12-07 실측): [15083033](https://www.data.go.kr/data/15083033/fileData.do) `소상공인시장진흥공단_상가(상권)정보_20260930`. 이용허락범위 "제한 없음", 무료, 분기(차기 2027-01-31). zip 349MB 안에 시도별 UTF-8 CSV 17개(1.5GB), 39열. 2,753,778행, 상가업소번호 중복 0. 시도 코드는 2026-07 통합 코드(12)다. 음식 815,570, 예술·스포츠 115,472, 카페 119,065. 저장 범위는 ADR-026.

### 표준데이터(축제·공연행사)

- 축제 필드: 축제명, 개최장소, 시작·종료일자, 내용, 주관·주최·후원기관, 전화, 홈페이지, 도로명·지번주소, 위도, 경도, 데이터기준일자, 제공기관. **원천 ID가 없다.**
- 공연행사 필드: 위에 더해 시작·종료시각, 요금정보(유료/무료/혼합), 관람요금(자유 텍스트), 객석수, 입장연령, 할인, 예매정보, 주차장 여부.
- API 요청변수(데이터 페이지 표, 2026-12-07): `pageNo`, `numOfRows`(최대 1,000), `type`, 그리고 출력 필드와 같은 이름의 값 일치 조건(`fstvlNm`, `opar`, `fstvlStartDate`, …, `latitude`, `longitude`). **반경·거리·기간 범위 검색이 없다.** 그래서 전국 전체를 받아 DB에서 거른다(ADR-028).
- API 출력 항목: 축제 `fstvlNm, opar, fstvlStartDate, fstvlEndDate, fstvlCo, mnnstNm, auspcInsttNm, suprtInsttNm, phoneNumber, homepageUrl, relateInfo, rdnmadr, lnmadr, latitude, longitude, referenceDate, instt_code, instt_nm`. 공연행사 `eventNm, opar, eventCo, eventStartDate, eventEndDate, eventStartTime, eventEndTime, chrgeInfo, mnnstNm, auspcInsttNm, phoneNumber, suprtInsttNm, seatNumber, admfee, entncAge, dscntInfo, atpn, homepageUrl, advantkInfo, prkplceYn, rdnmadr, lnmadr, latitude, longitude, referenceDate, instt_code, instt_nm`.
- 게이트웨이 오류(가짜 키 실호출, `api.data.go.kr`): 상가 API와 같은 HTTP 403 JSON `OpenAPI_ServiceResponse.cmmMsgHeader`, 미등록 키 코드 30. 정상 응답: 실키 확인(2026-12-07, 사용자 PC `pnpm probe:std`): 정상 응답은 `{header:{resultCode, resultMsg}, body:{items:{item:[…]}, numOfRows, pageNo, totalCount}}`(response 감싸기 없음, 쪽 정보는 숫자, 항목 값은 모두 문자열). 제공기관 키는 데이터 페이지 표기 `instt_code`·`instt_nm`과 달리 `insttCode`·`insttNm`이다(파서가 둘 다 받음). 전체 건수 축제 1,390·공연행사 10,790(파일과 같음) → 전체 조회 2회 + 11회. 날짜는 YYYY-MM-DD.
- 관람요금 예: "전석 10000원", "관내7000원+관외10000원", "협의중", "0". 정수 KRW로 바로 바꾸지 않는다. "0"을 무료로 해석하지 않는다.

### TMAP

| 항목 | 확인 내용 |
|---|---|
| 무료 한도(일) | 지도보기 100,000, POI 검색 20,000, 지오코딩 20,000, 경로안내(자동차·보행자) 1,000, 경로 매트릭스 20, 장소 혼잡도 100 |
| 대중교통 | 별도 상품. 무료체험 대중교통 경로 일 10건, 요약 일 10건. 초과 시 유료 가입 |
| 저장 | "얻어진 데이터는 저장 후 24시간 이상 사용할 수 없습니다"(TMAP API, 대중교통 공통) |
| 다중 프로젝트 | 같은 서비스에 프로젝트를 여러 개 만들면 불법 사용으로 간주 |
| 대중교통 요청 | `POST https://apis.openapi.sk.com/transit/routes`, `startX/startY/endX/endY`(WGS84), `count` 1~10, `searchDttm`(yyyymmddhhmi) |
| 대중교통 응답 | `totalTime`(초), `totalFare`(원), `transferCount`, 수단별 경로 수 |
| 미인증 응답 | HTTP 401 `{"error":{"id":"401","category":"gw","code":"UNAUTHORIZED"}}`(실측) |

출처: [TMAP API 약관](https://tmapapi.tmapmobility.com/terms.html), [TMAP 대중교통 약관](https://transit.tmapmobility.com/terms), [대중교통 경로 문서](https://transit.tmapmobility.com/docs/routes).

## 2. 오류 형식과 실패 정책

data.go.kr 게이트웨이 오류는 성공 응답과 봉투가 다르다.

```json
{"OpenAPI_ServiceResponse":{"cmmMsgHeader":{"errMsg":"SERVICE_KEY_IS_NULL","returnAuthMsg":"서비스 접근거부","returnReasonCode":"20"}}}
```

실측: 키 없음 HTTP 401(코드 20), 미등록 키 HTTP 403(코드 30). 다른 코드의 HTTP 상태는 아직 관측하지 못했다. 그래서 HTTP 상태보다 본문 코드를 우선한다.

| 코드 | 의미 | 처리 |
|---|---|---|
| 00, 0000 | 정상 | 성공 |
| 03 | 데이터 없음 | 빈 결과. 실패 아님 |
| 01, 02, 04, 05, 네트워크 오류 | 일시 오류 | 최대 4회, 지수 백오프 + 지터(상한 8초) |
| 23 | 초당 한도 초과 | 속도를 낮춰 재시도 |
| 22 | 일일 한도 초과 | 작업 중단, 체크포인트 저장, 다음 날 재개. 부분 결과를 완료로 기록하지 않음 |
| 10, 11, 12, 알 수 없는 코드, 형식 불일치 | 계약 문제 | 재시도 없이 실패. 격리(quarantine) 후 확인 |
| 20, 21, 29, 30, 31 | 키·권한 | 재시도 없이 실패. 키 상태 확인 |

구현: `experiments/data/src/datagokr.ts`(`parseResponse`, `ERROR_CODES`, `backoffMs`, `redact`). 실측 오류 본문으로 테스트했다.

## 3. 키 요구사항

| 변수 | 제공처 | 전달 방식 | 위치 |
|---|---|---|---|
| `TOUR_API_KEY` | TourAPI | 쿼리 `serviceKey`(Decoding 키를 URL 인코딩) | 서버 전용 |
| `COMMERCIAL_API_KEY` | 상가정보 | 쿼리 `serviceKey` | 서버 전용 |
| `PUBLIC_STD_API_KEY` | 축제·공연행사 표준 API | 쿼리 `serviceKey` | 서버 전용(Edge Function events-sync, ADR-028). 없으면 `COMMERCIAL_API_KEY`를 쓴다 |
| `TMAP_API_KEY`, `TRANSIT_API_KEY` | TMAP | 앱키 헤더(헤더 이름은 문서가 JS로 렌더링돼 미확인) | 서버 전용. 지도 SDK 키는 도메인 제한 공개 키 |

- 쿼리 파라미터 키는 URL에 들어가므로 로그·오류 메시지·원본 저장 시 반드시 지운다(`redact`).
- 이 클라우드 환경의 네트워크 비밀(헤더 주입)로는 data.go.kr 키를 넣을 수 없다. 실호출하려면 사용자가 환경 변수로 넣거나 사용자 PC에서 스크립트를 실행해야 한다.

## 4. 행정구역 변경

상가정보 활용가이드의 "2026년 7월 기준" 시도 코드표:

11 서울특별시, **12 전남광주통합특별시**, 26 부산, 27 대구, 28 인천, 30 대전, 31 울산, 36 세종, 41 경기, 43 충북, 44 충남, 47 경북, 48 경남, 50 제주, 51 강원, 52 전북. 총 16개.

- 근거: 위 공식 코드표, 정부 발표 [K-공감](https://gonggam.korea.kr/newsContentView.es?mid=a12503000000&section_id=NCCD_POLICY&news_id=8b9422d1-e993-4b00-9c75-fa1da37638c2), [정책브리핑](https://www.korea.kr/news/policyNewsView.do?newsId=148960435). 대구·경북, 대전·충남 통합은 2026-02 국회 상임위 단계까지 확인했고 코드표에는 반영되지 않았다(별도 시도로 남음).
- 표준데이터 주소에는 옛 이름(광주광역시·전라남도)이 410건 남아 있다. 주소 첫 어절로 시도를 판별할 때 옛 이름을 통합 시도로 묶는다.
- TourAPI 법정동 코드표(`ldongCode2`)가 통합을 반영했는지는 키가 있어야 확인할 수 있다.
- 시도 목록은 코드에 개수를 박지 않고 코드표 데이터로 관리한다(`experiments/data/src/regions.ts`).

## 5. T03 표본 결과(표준데이터, 키 없이 실측)

조건: 공공데이터포털 파일 다운로드 CSV(CP949) 2026-12-04 수신. 원본은 커밋하지 않았다. 기준일 2026-12-04, '진행·예정'은 종료일이 기준일 이후인 건. 결과 원본 `experiments/data/results/t03-*.json`(SHA-256 포함).

| 시도 | 축제 전체 | 축제 진행·예정 | 행사 전체 | 행사 진행·예정 | 행사 좌표 유효 | 주소에 옛 시도명 |
|---|---:|---:|---:|---:|---:|---:|
| 서울특별시 | 195 | 2 | 540 | 12 | 97% | 0 |
| 전남광주통합특별시 | 172 | 3 | 1178 | 23 | 93% | 410 |
| 부산광역시 | 46 | 3 | 358 | 11 | 100% | 0 |
| 대구광역시 | 57 | 4 | 1412 | 13 | 100% | 0 |
| 인천광역시 | 52 | 2 | 391 | 14 | 98% | 0 |
| 대전광역시 | 13 | **0** | 10 | **0** | 100% | 0 |
| 울산광역시 | 28 | 0 | 138 | 5 | 100% | 0 |
| 세종특별자치시 | 5 | **0** | 132 | **0** | **0%** | 0 |
| 경기도 | 243 | 1 | 2032 | 33 | 96% | 0 |
| 충청북도 | 59 | 0 | 511 | 14 | 99% | 0 |
| 충청남도 | 120 | 4 | 655 | 3 | 92% | 0 |
| 경상북도 | 97 | 2 | 1408 | 13 | 95% | 0 |
| 경상남도 | 88 | 2 | 600 | 5 | 93% | 0 |
| 제주특별자치도 | 50 | 1 | 436 | 1 | 100% | 0 |
| 강원특별자치도 | 96 | 5 | 398 | 3 | 81% | 7 |
| 전북특별자치도 | 69 | 2 | 591 | 36 | 97% | 0 |
| **합계** | **1,390** | **31** | **10,790** | **186** | 95% | 417 |

추가 관측:
- 데이터기준일자 범위: 축제 2018-05-01~2026-11-26, 행사 2017-04-24~2026-11-27. 지난 행사가 계속 쌓여 있다. 종료일 필터가 필수다.
- 중복(이름·시작일·종료일·주소 동일): 축제 22건, 행사 487건.
- 좌표 누락: 축제 244건(18%), 행사 574건(5%). 범위 밖 7건. 위경도 뒤바뀜 0건.
- 행사 시작시각은 거의 모두 HH:MM으로 채워져 있다(10,786/10,790). 실제 회차 시각인지 대표값인지는 구분되지 않는다.
- 요금정보(유료/무료/혼합)는 10,789건에 있다. 관람요금 텍스트는 4,770건(44%)에만 있다. 예매정보는 4,205건(39%).
- 시도 판별: 도로명주소 기준이 대부분이다. 판별 불가 0건.

해석:
- 축제·행사는 보조 데이터다. 기준일 기준 진행·예정 건수가 시도당 0~36건이다. 발견 기능의 본체는 TourAPI(관광지·문화시설·레포츠·음식점)와 상가정보가 맡아야 한다.
- 이 표는 표준데이터 한 출처의 커버리지다. 전국 출시 게이트(docs/05)를 판단하는 값이 아니다.

## 6. BLOCKED와 미확인

| 항목 | 상태 | 풀리는 조건 |
|---|---|---|
| TourAPI 실호출: 시도별 관광타입 건수, 상세 운영시간·요금 채움률, 법정동 코드 통합 반영 | BLOCKED | `TOUR_API_KEY` 발급(자동승인) 후 `experiments/data/src/live-sample.ts` 실행 |
| 상가정보 시도별 R1·I2 업소 수 | DONE(파일 기준, 2026-12-07) | 파일로 실측(위 상가 절, ADR-026). API 실호출(반경 조회 한도·응답 시간)은 `COMMERCIAL_API_KEY` 발급 후 |
| TMAP 경로·대중교통 실호출, 지역·시간대 커버리지 | BLOCKED | TMAP 가입·앱키. 대중교통 무료 일 10건으로는 표본이 작다 |
| TMAP 유료 단가 | 미확인 | 상품 페이지가 JS 렌더링. 가입 후 콘솔 또는 문의 |
| TMAP 경로 결과를 다른 지도 위에 표시해도 되는지 | 미확인 | 약관 본문 정적 페이지에 조항 없음. 제휴 문의 필요 |
| TMAP 앱키 헤더 이름 | 미확인 | 개발 가이드 확인 |
| 표준데이터 이용허락 조건 | 부분 확인(2026-12-07) | 데이터 페이지에는 표기 없음. 공공데이터법 제3조 제4항·제17조 제1항 제2호 원문 확인 → 사실 필드만 저장(ADR-025, 사용자 확인 필요). 개별 기관의 별도 조건은 미확인 |
| TourAPI 운영계정 트래픽 상한 | 미확인 | 활용사례 등록 후 신청 |
| TourAPI '실시간'과 '일 1회' 갱신 표기 차이 | 미확인 | 실호출 `modifiedtime` 분포로 확인 |

## 7. 이전 PoC에 주는 영향

- `NOW_Data_Pipeline_v02`의 `tourUrl`은 지역 필터 없이 `areaBasedList2`만 부른다. 지역별 수집으로 바꿀 때 `areaCode`가 아니라 `lDongRegnCd`를 써야 한다.
- PoC `getPage`는 HTTP 오류를 일괄 실패로 처리한다. 게이트웨이 오류 봉투와 코드별 처리(일일 한도 중단, 데이터 없음은 빈 결과)를 반영해야 한다.
- 축제·행사 임시 식별자(명칭·주소·기간 조합)는 중복 487건을 고려해 정규화 후 만든다.
