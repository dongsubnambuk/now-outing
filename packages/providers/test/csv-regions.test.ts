import { describe, expect, it } from 'vitest';
import { matchSido, parseCsv, SIDO, toRecords } from '../src/index.ts';

describe('CSV', () => {
  it('따옴표 안 쉼표·줄바꿈·이스케이프와 BOM', () => {
    const rows = parseCsv('﻿a,b\r\n"x,1","줄\n바꿈 ""인용"""\n');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x,1', '줄\n바꿈 "인용"'],
    ]);
  });

  it('열 수가 다른 행은 malformed로 분리', () => {
    const { records, malformed } = toRecords(parseCsv('a,b\n1,2\n3\n'));
    expect(records).toEqual([{ a: '1', b: '2' }]);
    expect(malformed).toEqual([3]);
  });

  it('닫히지 않은 따옴표는 실패', () => {
    expect(() => parseCsv('a\n"b')).toThrow('따옴표');
  });
});

describe('시도', () => {
  it('2026-07 기준 16개', () => {
    expect(SIDO).toHaveLength(16);
  });

  it('통합 이전 이름은 통합 시도로, 광주 단독은 모호', () => {
    expect(matchSido('전라남도 순천시')).toMatchObject({ sido: { code: '12' }, legacy: true });
    expect(matchSido('전남광주통합특별시 북구')).toMatchObject({ sido: { code: '12' }, legacy: false });
    expect(matchSido('경기도 광주시 오포읍')).toMatchObject({ sido: { code: '41' } });
    expect(matchSido('광주 북구')).toBe('ambiguous');
    expect(matchSido('')).toBeUndefined();
  });
});
