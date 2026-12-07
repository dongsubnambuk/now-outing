// [가상] 표준데이터 API 응답. 가상 CSV fixture(std-*.sample.csv)의 각 행을 API 영문 항목명으로 바꿔 만든다.
// 구조는 실키 점검(`pnpm probe:std`, 2026-12-07, 사용자 PC)에서 확인한 형태를 따른다:
//   { header: { resultCode, resultMsg }, body: { items: { item: [...] }, numOfRows, pageNo, totalCount } }
//   numOfRows·pageNo·totalCount는 숫자, 항목 값은 모두 문자열. 제공기관 키는 insttCode·insttNm(데이터 페이지 표의 instt_code와 다름).
// 데이터 없음 응답(resultCode '03')의 모양은 아직 실측하지 않았다.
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
    제공기관코드: 'insttCode',
    제공기관명: 'insttNm',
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
    제공기관코드: 'insttCode',
    제공기관명: 'insttNm',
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

/** 실측 형태(위 설명) */
export function stdApiPage(items: Record<string, unknown>[], totalCount: number, pageNo = 1): string {
  return JSON.stringify({
    header: { resultCode: '00', resultMsg: 'NORMAL_SERVICE' },
    body: { items: { item: items }, numOfRows: 1000, pageNo, totalCount },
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
        // 데이터 없음 모양은 미실측. 결과코드 03(데이터 페이지 오류 코드 표)만 맞춘다
        text: JSON.stringify({ header: { resultCode: '03', resultMsg: 'NODATA_ERROR' }, body: {} }),
      };
    }
    return {
      status: 200,
      text: stdApiPage(all.slice((pageNo - 1) * numOfRows, pageNo * numOfRows), all.length, pageNo),
    };
  };
  return { urls, fetchText };
}
