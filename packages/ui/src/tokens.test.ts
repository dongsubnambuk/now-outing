// @vitest-environment node
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { themes } from './tokens.ts';
import { renderTokensCss } from './tokens-css.ts';

function lum(hex: string): number {
  const v = hex.replace('#', '');
  const c = [0, 2, 4].map((i) => Number.parseInt(v.slice(i, i + 2), 16) / 255);
  const [r, g, b] = c.map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

describe('tokens', () => {
  it('tokens.css가 tokens.ts와 일치한다 (node scripts/gen-tokens.ts로 재생성)', () => {
    const committed = readFileSync(new URL('./styles/tokens.css', import.meta.url), 'utf8');
    expect(committed).toBe(renderTokensCss());
  });

  it('라이트와 다크가 같은 토큰 이름을 가진다', () => {
    expect(Object.keys(themes.dark).sort()).toEqual(Object.keys(themes.light).sort());
  });

  // WCAG 2.2 AA: 일반 텍스트 4.5:1
  const textPairs: Array<[string, string, string]> = [
    ['color-text', 'color-bg', '본문/배경'],
    ['color-text', 'color-surface', '본문/카드'],
    ['color-text-secondary', 'color-bg', '보조/배경'],
    ['color-text-secondary', 'color-surface', '보조/카드'],
    ['color-text-secondary', 'color-surface-sunk', '보조/움푹'],
    ['color-text-tertiary', 'color-surface', '3차/카드'],
    ['color-on-primary', 'color-primary', 'CTA 글자'],
    ['color-primary-text', 'color-surface', '강조 글자/카드'],
    ['color-on-selected', 'color-selected', '선택 칩'],
    ['color-ok', 'color-surface', '영업 중'],
    ['color-event', 'color-surface', '행사'],
    ['color-warn', 'color-surface', '경고'],
    ['color-live', 'color-surface', '진행 중'],
    ['color-fixture', 'color-bg', '예시 표시'],
  ];
  for (const theme of ['light', 'dark'] as const) {
    const t = themes[theme] as Record<string, string>;
    for (const [fg, bg, name] of textPairs) {
      it(`${theme} ${name} ≥ 4.5:1`, () => {
        const f = t[fg];
        const b = t[bg];
        if (!f?.startsWith('#') || !b?.startsWith('#')) throw new Error(`hex 아님: ${fg}/${bg}`);
        expect(ratio(f, b)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it('라이트 연한 배경 위 글자도 4.5:1 이상', () => {
    const t = themes.light;
    expect(ratio(t['color-on-primary-soft'], t['color-primary-soft'])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['color-warn'], t['color-warn-soft'])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['color-ok'], t['color-ok-soft'])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['color-event'], t['color-event-soft'])).toBeGreaterThanOrEqual(4.5);
    expect(ratio(t['color-fixture'], t['color-fixture-soft'])).toBeGreaterThanOrEqual(4.5);
  });

  it('아바타 흰 글자 4.5:1 이상(양 테마)', () => {
    for (const theme of ['light', 'dark'] as const) {
      for (const k of ['avatar-1', 'avatar-2', 'avatar-3', 'avatar-4'] as const) {
        expect(ratio('#FFFFFF', themes[theme][k])).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('다크 히어로 글자는 그라데이션 양 끝에서 4.5:1 이상', () => {
    for (const stop of ['#FF9A3D', '#FF6B6B', '#FF5FA2']) {
      expect(ratio(themes.dark['hero-text'], stop)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(themes.dark['hero-text-secondary'], stop)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
