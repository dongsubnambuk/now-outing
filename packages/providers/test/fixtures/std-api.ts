// [가상] 표준데이터 API 응답. 가상 CSV fixture(std-*.sample.csv)의 각 행을 API 영문 항목명으로 바꿔 만든다.
// 영문 항목명은 데이터 페이지 출력결과 표(2026-12-07)를 따른다. JSON 중첩(response.header/body.items)은 추정이다.
// 실제 키로 `pnpm probe:std`를 돌려 구조를 확인한다(ADR-028).
import { readFileSync } from 'node:fs';
import { parseCsv, type StandardKind, toRecords } from '../../src/index.ts';

const FILE_TO_API: Record<StandardKind, Record<string, string>> = {
  festival: {
    축제명: 'fstvlNm',
    개최장소: 'opar',
    축제시작일자: 'fstvlStartDate',
    축제종료일자: 'fstvlEndDate',
    축제내용: 'fstvlCo',
    주관기관명: 'mnnstNm',
    주최기관명: 'auspcInsttNm',
    후원기관명: 'suprtInsttNm',
    전화번호: 'phoneNumber',
    홈페이지주소: 'homepageUrl',
    관련정보: 'relateInfo',
    소재지도로명주소: 'rdnmadr',
    소재지지번주소: 'lnmadr',
    위도: 'latitude',
    경도: 'longitude',
    데이터기준일자: 'referenceDate',
    제공기관코드: 'instt_code',
    제공기관명: 'instt_nm',
  },
  event: {
    행사명: 'eventNm',
    장소: 'opar',
    행사내용: 'eventCo',
    행사시작일자: 'eventStartDate',
    행사종료일자: 'eventEndDate',
    행사시작시각: 'eventStartTime',
    행사종료시각: 'eventEndTime',
    요금정보: 'chrgeInfo',
    주관기관명: 'mnnstNm',
    주최기관명: 'auspcInsttNm',
    전화번호: 'phoneNumber',
    후원기관명: 'suprtInsttNm',
    객석수: 'seatNumber',
    관람요금: 'admfee',
    입장연령: 'entncAge',
    할인정보: 'dscntInfo',
    유의사항: 'atpn',
    홈페이지주소: 'homepageUrl',
    예매정보: 'advantkInfo',
    주차장보유여부: 'prkplceYn',
    소재지도로명주소: 'rdnmadr',
    소재지지번주소: 'lnmadr',
    위도: 'latitude',
    경도: 'longitude',
    데이터기준일자: 'referenceDate',
    제공기관코드: 'instt_code',
    제공기관명: 'instt_nm',
  },
};

/** 가상 CSV fixture를 API 항목 배열로 */
export function stdApiItems(kind: StandardKind): Record<string, string>[] {
  const text = readFileSync(new URL(`./std-${kind}.sample.csv`, import.meta.url), 'utf8');
  const { records } = toRecords(parseCsv(text));
  return records.map((r) => {
    const item: Record<string, string> = {};
    for (const [file, api] of Object.entries(FILE_TO_API[kind])) item[api] = r[file] ?? '';
    return item;
  });
}

/** 추정 형태: { response: { header, body: { items, totalCount, numOfRows, pageNo } } }. 숫자는 문자열로 온다고 가정 */
export function stdApiPage(items: Record<string, unknown>[], totalCount: number, pageNo = 1): string {
  return JSON.stringify({
    response: {
      header: { resultCode: '00', resultMsg: 'NORMAL_SERVICE', type: 'json' },
      body: { items, totalCount: String(totalCount), numOfRows: '1000', pageNo: String(pageNo) },
    },
  });
}

/** 전체 항목을 쪽으로 나눠 주는 가짜 API. 호출한 URL을 남긴다 */
export function fakeStdApi(byKind: Partial<Record<StandardKind, Record<string, unknown>[]>>, numOfRows: number) {
  const urls: string[] = [];
  const fetchText = async (url: string) => {
    urls.push(url);
    const kind: StandardKind = url.includes('cltur_fstvl') ? 'festival' : 'event';
    const pageNo = Number(/pageNo=(\d+)/.exec(url)?.[1] ?? '1');
    const all = byKind[kind] ?? [];
    if (all.length === 0) {
      return {
        status: 200,
        text: JSON.stringify({ response: { header: { resultCode: '03', resultMsg: 'NODATA_ERROR' } } }),
      };
    }
    return {
      status: 200,
      text: stdApiPage(all.slice((pageNo - 1) * numOfRows, pageNo * numOfRows), all.length, pageNo),
    };
  };
  return { urls, fetchText };
}
