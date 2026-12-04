import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, coordStatus, summarize } from '../src/coverage.ts';
import { parseCsv, toRecords } from '../src/csv.ts';
import { matchSido, SIDO } from '../src/regions.ts';

test('시도 표는 2026-07 기준 16개이고 코드가 겹치지 않는다', () => {
  assert.equal(SIDO.length, 16);
  assert.equal(new Set(SIDO.map((s) => s.code)).size, 16);
});

test('통합 이전 이름은 전남광주통합특별시로 묶고 legacy로 표시한다', () => {
  const m = matchSido('전라남도 보성군 보성읍');
  assert.ok(m && m !== 'ambiguous');
  assert.equal(m.sido.code, '12');
  assert.equal(m.legacy, true);
  const now = matchSido('전남광주통합특별시 보성군 보성읍');
  assert.ok(now && now !== 'ambiguous');
  assert.equal(now.legacy, false);
});

test('경기도 광주시는 경기도로, 첫 어절이 광주시인 주소는 모호로 둔다', () => {
  const m = matchSido('경기도 광주시 오포읍');
  assert.ok(m && m !== 'ambiguous');
  assert.equal(m.sido.code, '41');
  assert.equal(matchSido('광주시 북구'), 'ambiguous');
  assert.equal(matchSido(''), undefined);
  assert.equal(matchSido('알수없음 어딘가'), undefined);
});

test('CSV 파서는 따옴표 안 쉼표·줄바꿈·이스케이프를 처리한다', () => {
  const rows = parseCsv('a,b,c\r\n1,"x, y","줄\n바꿈"\n2,"he said ""hi""",\n');
  assert.deepEqual(rows, [
    ['a', 'b', 'c'],
    ['1', 'x, y', '줄\n바꿈'],
    ['2', 'he said "hi"', ''],
  ]);
  const { records, malformed } = toRecords([['a', 'b'], ['1', '2'], ['only']]);
  assert.deepEqual(records, [{ a: '1', b: '2' }]);
  assert.deepEqual(malformed, [3]);
  assert.throws(() => parseCsv('a,"b'));
});

test('좌표 상태: 정상·뒤바뀜·누락·범위 밖', () => {
  assert.equal(coordStatus('35.1', '129.0'), 'valid');
  assert.equal(coordStatus('129.0', '35.1'), 'swapped');
  assert.equal(coordStatus('', '129'), 'missing');
  assert.equal(coordStatus('0', '0'), 'outside');
});

test('addDays는 월·윤년 경계를 넘는다', () => {
  assert.equal(addDays('2026-12-04', 90), '2027-03-04');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});

test('summarize: 진행·예정, 90일, 중복, 주소 판별 근거, 행사 시각·요금', () => {
  const base = {
    행사명: 'A',
    행사시작일자: '2026-12-10',
    행사종료일자: '2026-12-12',
    행사시작시각: '19:00',
    관람요금: '',
    요금정보: '무료',
    예매정보: '',
    소재지도로명주소: '부산광역시 해운대구 1',
    소재지지번주소: '',
    위도: '35.16',
    경도: '129.16',
    데이터기준일자: '2026-11-01',
    제공기관명: '부산광역시 해운대구',
  };
  const r = summarize(
    'event',
    [
      base,
      { ...base }, // 중복
      { ...base, 행사명: 'B', 행사시작일자: '2026-01-01', 행사종료일자: '2026-01-02', 행사시작시각: '' }, // 지난 행사
      { ...base, 행사명: 'C', 행사시작일자: '2027-06-01', 행사종료일자: '2027-06-01', 요금정보: '' }, // 90일 밖
      { ...base, 행사명: 'D', 소재지도로명주소: '', 소재지지번주소: '', 제공기관명: '전라남도 보성군' }, // 제공기관 기준
      { ...base, 행사명: 'E', 행사시작일자: '미정' },
    ],
    '2026-12-04',
  );
  const busan = r.regions.find((x) => x.code === '26');
  assert.ok(busan);
  assert.equal(busan.rows, 5);
  assert.equal(busan.activeOrUpcoming, 3); // A, A(중복), C
  assert.equal(busan.within90d, 2);
  assert.equal(busan.startTimeKnown, 4);
  assert.equal(busan.feeLabelKnown, 4); // C는 요금정보 비어 있음
  assert.equal(busan.feeTextPresent, 0);
  assert.equal(r.duplicateRows, 1);
  assert.equal(r.invalidDateRows, 1);
  assert.equal(r.regionBasis.provider, 1);
  const jn = r.regions.find((x) => x.code === '12');
  assert.equal(jn?.rows, 1);
  assert.equal(jn?.legacyAddress, 0, '제공기관명 기준 판별은 주소 legacy로 세지 않는다');
  assert.throws(() => summarize('festival', [], '2026/12/04'));
});
