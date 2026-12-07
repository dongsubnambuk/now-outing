import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  decodeKoreanText,
  isCalendarDate,
  normalizeStandardEvents,
  parseCoord,
  parseCsv,
  safeHomepage,
  toRecords,
} from '../src/index.ts';

const REF = '2026-12-07';

function load(name: string) {
  const { text } = decodeKoreanText(readFileSync(new URL(`./fixtures/${name}`, import.meta.url)));
  const { records, malformed } = toRecords(parseCsv(text));
  expect(malformed).toEqual([]);
  return records;
}

describe('디코딩', () => {
  it('UTF-8을 먼저, 실패하면 EUC-KR로 읽는다', () => {
    expect(decodeKoreanText(new TextEncoder().encode('축제'))).toEqual({
      text: '축제',
      encoding: 'utf-8',
      replacementCount: 0,
    });
    // EUC-KR '가' = B0 A1
    expect(decodeKoreanText(new Uint8Array([0xb0, 0xa1]))).toEqual({
      text: '가',
      encoding: 'euc-kr',
      replacementCount: 0,
    });
  });

  it('EUC-KR에도 없는 바이트는 개수를 센다', () => {
    // B0 A1(가) + FF FF(정의 없음)
    const r = decodeKoreanText(new Uint8Array([0xb0, 0xa1, 0xff, 0xff]));
    expect(r.encoding).toBe('euc-kr');
    expect(r.replacementCount).toBeGreaterThan(0);
  });
});

describe('검증 도우미', () => {
  it('달력에 없는 날짜를 거부한다', () => {
    expect(isCalendarDate('2026-12-31')).toBe(true);
    expect(isCalendarDate('2026-02-30')).toBe(false);
    expect(isCalendarDate('2026-12-31 00:00')).toBe(false);
  });

  it('좌표: 정상·뒤바뀜·누락·국외', () => {
    expect(parseCoord('35.5', '129.3')).toEqual({ latitude: 35.5, longitude: 129.3 });
    expect(parseCoord('129.3', '35.5')).toBe('COORD_SWAPPED');
    expect(parseCoord('', '129.3')).toBe('COORD_MISSING');
    expect(parseCoord('0', '0')).toBe('COORD_OUTSIDE_KR');
  });

  it('홈페이지는 http(s)만 링크로 남긴다', () => {
    expect(safeHomepage('https://example.org/a')).toBe('https://example.org/a');
    expect(safeHomepage('www.example.org')).toBe('http://www.example.org/');
    expect(safeHomepage('javascript:alert(1)')).toBeNull();
    expect(safeHomepage('example.org')).toBeNull();
    expect(safeHomepage('https://user:pw@example.org')).toBeNull();
    expect(safeHomepage('')).toBeNull();
  });
});

describe('공연행사 정규화(가상 fixture)', () => {
  it('정상 6건, 격리 6건, 지난 행사 1건', async () => {
    const r = await normalizeStandardEvents('event', load('std-event.sample.csv'), REF);
    expect(r.activities.map((a) => a.title)).toEqual([
      '[가상] 시청 광장 음악회',
      '[가상] 소극장 연극',
      '[가상] 같은 장소 두 번째 공연',
      '[가상] 시시청 광장 음악회',
      '[가상] 옛 시도명 주소',
      '[가상] 먼 곳 공연',
    ]);
    expect(r.rejected.map((x) => [x.row, x.reason])).toEqual([
      [6, 'COORD_SWAPPED'],
      [7, 'COORD_MISSING'],
      [8, 'INVALID_DATE'],
      [9, 'END_BEFORE_START'],
      [11, 'DUPLICATE'],
      [12, 'MISSING_NAME'],
    ]);
    expect(r.skippedEnded).toBe(1);
  });

  it('사실 필드만 담고 소개 글·전화번호는 담지 않는다', async () => {
    const r = await normalizeStandardEvents('event', load('std-event.sample.csv'), REF);
    const json = JSON.stringify(r);
    expect(json).not.toContain('소개 글');
    expect(json).not.toContain('000-0000-0000');
  });

  it('시각·요금은 원천에 있는 만큼만', async () => {
    const [concert, play, second, , legacy] = (
      await normalizeStandardEvents('event', load('std-event.sample.csv'), REF)
    ).activities;
    expect(concert).toMatchObject({ localStartTime: '19:30', localEndTime: '21:00', feeLabel: 'FREE', feeText: null });
    expect(play).toMatchObject({
      localStartTime: '15:00',
      localEndTime: null,
      feeLabel: 'PAID',
      feeText: '전석 10000원',
    });
    expect(play?.homepageUrl).toBe('http://www.example.org/');
    expect(second).toMatchObject({ feeLabel: 'MIXED', homepageUrl: null });
    // '25:00'은 시각으로 받지 않는다
    expect(legacy?.localStartTime).toBeNull();
  });

  it('같은 제공기관·장소·좌표는 같은 장소 키', async () => {
    const [, play, second] = (await normalizeStandardEvents('event', load('std-event.sample.csv'), REF)).activities;
    expect(play?.venue.key).toBe(second?.venue.key);
    expect(play?.externalId).not.toBe(second?.externalId);
    expect(play?.externalId).toMatch(/^9990001:[0-9a-f]{24}$/);
  });

  it('시도 코드: 통합 이전 주소는 통합 시도로, 표시는 legacy', async () => {
    const acts = (await normalizeStandardEvents('event', load('std-event.sample.csv'), REF)).activities;
    expect(acts[0]?.venue.regionCode).toBe('31');
    expect(acts[4]?.venue).toMatchObject({ regionCode: '12', legacyAddress: true });
    expect(acts[5]?.venue.regionCode).toBe('11');
  });

  it('외부 ID는 실행마다 같다(재수집 멱등의 전제)', async () => {
    const a = await normalizeStandardEvents('event', load('std-event.sample.csv'), REF);
    const b = await normalizeStandardEvents('event', load('std-event.sample.csv'), REF);
    expect(a.activities.map((x) => x.externalId)).toEqual(b.activities.map((x) => x.externalId));
  });
});

describe('축제 정규화(가상 fixture)', () => {
  it('요금 필드가 없으면 UNKNOWN, 모호한 광주 주소는 시도 null', async () => {
    const r = await normalizeStandardEvents('festival', load('std-festival.sample.csv'), REF);
    expect(r.activities).toHaveLength(2);
    expect(r.activities[0]).toMatchObject({
      categoryCode: 'FESTIVAL',
      feeLabel: 'UNKNOWN',
      localStartTime: null,
      sourceUpdatedAt: '2026-09-30',
    });
    expect(r.activities[1]?.venue.regionCode).toBeNull();
  });

  it('기준일 형식이 틀리면 실패한다', async () => {
    await expect(normalizeStandardEvents('festival', [], '2026-13-01')).rejects.toThrow('기준일');
  });
});

describe('디코딩 오류 행', () => {
  it('저장 필드에 U+FFFD가 있으면 ENCODING_ERROR로 격리, 저장하지 않는 필드면 통과', async () => {
    const base = load('std-event.sample.csv')[0] as Record<string, string>;
    const broken = { ...base, 행사명: '[가상] 깨진\uFFFD이름' };
    const okDesc = { ...base, 행사명: '[가상] 소개만 깨짐', 행사내용: '깨진\uFFFD소개' };
    const r = await normalizeStandardEvents('event', [broken, okDesc], REF);
    expect(r.rejected).toEqual([expect.objectContaining({ row: 2, reason: 'ENCODING_ERROR', field: '행사명' })]);
    expect(r.activities.map((a) => a.title)).toEqual(['[가상] 소개만 깨짐']);
  });
});
