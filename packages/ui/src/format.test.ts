// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  formatClock,
  formatDistance,
  formatDuration,
  formatKRW,
  formatMinutes,
  formatPrice,
  formatTravel,
} from './format.ts';

describe('format', () => {
  it('KRW 정수만 허용한다', () => {
    expect(formatKRW(30000)).toBe('30,000원');
    expect(formatKRW(0)).toBe('0원');
    expect(() => formatKRW(1000.5)).toThrow(RangeError);
    expect(() => formatKRW(-1)).toThrow(RangeError);
  });

  it('가격 미확인을 숨기지 않는다', () => {
    expect(formatPrice({ kind: 'unknown' })).toBe('가격 미확인');
    expect(formatPrice({ kind: 'free' })).toBe('무료');
    expect(formatPrice({ kind: 'perPerson', krw: 18000 })).toBe('1인 18,000원');
    expect(formatPrice({ kind: 'perPerson', krw: 7000, approx: true })).toBe('1인 약 7,000원');
  });

  it('UTC 시각을 Asia/Seoul로 표시한다', () => {
    // 2026-12-05 12:30 UTC = 21:30 KST
    expect(formatClock('2026-12-05T12:30:00Z')).toBe('21:30');
    // 자정 넘김: 15:05 UTC = 00:05 KST
    expect(formatClock('2026-12-05T15:05:00Z')).toBe('00:05');
    expect(() => formatClock('not-a-date')).toThrow(RangeError);
  });

  it('초 단위 소요시간을 한국어로 표시한다', () => {
    expect(formatDuration(25800)).toBe('7시간 10분');
    expect(formatDuration(2700)).toBe('45분');
    expect(formatDuration(3600)).toBe('1시간');
    expect(formatDuration(0)).toBe('0분');
    expect(() => formatDuration(-1)).toThrow(RangeError);
  });

  it('이동 수단과 시간을 함께 표시한다', () => {
    expect(formatTravel('walk', 360)).toBe('도보 6분');
    expect(formatTravel('bus', 840)).toBe('버스 14분');
    expect(formatMinutes(660)).toBe('11분');
  });
});

describe('formatDistance (T07)', () => {
  it('단위를 나눠 직선거리로 표시한다', () => {
    expect(formatDistance(0)).toBe('직선 10m');
    expect(formatDistance(354)).toBe('직선 350m');
    expect(formatDistance(994)).toBe('직선 990m');
    expect(formatDistance(995)).toBe('직선 1.0km');
    expect(formatDistance(1249)).toBe('직선 1.2km');
    expect(formatDistance(9949)).toBe('직선 9.9km');
    expect(formatDistance(12_600)).toBe('직선 13km');
  });
  it('잘못된 값은 오류', () => {
    expect(() => formatDistance(-1)).toThrow();
    expect(() => formatDistance(Number.NaN)).toThrow();
  });
  it('유료 금액 미확인', () => {
    expect(formatPrice({ kind: 'paid' })).toBe('유료 · 금액 확인 필요');
  });
});
