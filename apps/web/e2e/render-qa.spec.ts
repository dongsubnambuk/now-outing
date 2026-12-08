// T07 렌더 QA. 기본 e2e에서는 건너뛴다. NOW_RENDER_QA=1일 때만 돌고 design/reviews/T07에 캡처·보고서를 쓴다.
// 화면 데이터는 테스트 fixture다(e2e/support.ts). 실데이터가 아니다.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { type Browser, type BrowserContextOptions, expect, type Page, test } from '@playwright/test';
import { EMPTY_EVENTS, EMPTY_PLACES } from '../test/fixtures/discovery.ts';
import { fixClock, type MockOptions, mockSupabase } from './support.ts';

const OUT = new URL('../../../design/reviews/T07/', import.meta.url);
const AXE = createRequire(new URL('../../../packages/ui/package.json', import.meta.url)).resolve('axe-core/axe.min.js');

test.skip(!process.env.NOW_RENDER_QA, 'NOW_RENDER_QA=1일 때만 실행');

type Theme = 'light' | 'dark';
interface Scene {
  name: string;
  url: string;
  mock?: MockOptions;
  /** 캡처 전 조작 */
  act?: (page: Page) => Promise<void>;
  /** 첫 화면 대신 전체 페이지 */
  full?: boolean;
}

const SCENES: Scene[] = [
  { name: 'home-start', url: '/' },
  { name: 'home', url: '/?at=11440' },
  {
    name: 'home-end',
    url: '/?at=11440',
    // 고정 하단 버튼이 마지막 내용을 가리지 않는지 실제 스크롤 끝에서 본다
    act: async (p) => {
      await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await p.waitForTimeout(200);
    },
  },
  { name: 'explore-all', url: '/explore?at=11440', full: true },
  { name: 'explore-cafe', url: '/explore?at=11440&cat=cafe&r=2000' },
  {
    name: 'sheet-location',
    url: '/?at=11440',
    act: async (p) => {
      await p.getByRole('button', { name: /기준 위치 바꾸기/ }).click();
      await p.getByRole('dialog').waitFor();
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'sheet-event',
    url: '/?at=11440',
    act: async (p) => {
      await p.getByRole('button', { name: /테스트 겨울 빛 축제/ }).click();
      await p.getByRole('dialog', { name: '테스트 겨울 빛 축제' }).waitFor();
      await p.waitForTimeout(400);
    },
  },
  {
    name: 'sheet-place',
    url: '/explore?at=11440&cat=food',
    act: async (p) => {
      await p.getByRole('button', { name: /테스트 국수집/ }).click();
      await p.getByRole('dialog', { name: '테스트 국수집' }).waitFor();
      await p.waitForTimeout(400);
    },
  },
  { name: 'empty', url: '/explore?at=51770', mock: { events: EMPTY_EVENTS, places: EMPTY_PLACES } },
  {
    name: 'error',
    url: '/explore?at=11440&cat=pub',
    mock: { places: { status: 429, body: { error: { code: 'RATE_LIMITED' } } } },
  },
  {
    name: 'gps-denied',
    url: '/',
    act: async (p) => {
      await p.getByRole('button', { name: '현재 위치로 찾기' }).click();
      await p.getByText('위치 권한이 꺼져 있어요').first().waitFor();
    },
  },
];

const VIEWPORTS = [
  { w: 320, h: 640 },
  { w: 360, h: 800 },
  { w: 390, h: 844 },
  { w: 768, h: 1024 },
  { w: 1440, h: 900 },
];
/** 모든 장면은 390에서, 핵심 장면은 모든 폭에서 */
const ALL_WIDTH_SCENES = new Set(['home-start', 'home', 'home-end', 'explore-all', 'sheet-location']);

interface Row {
  scene: string;
  theme: Theme;
  width: number;
  overflowPx: number;
  axe: { id: string; impact: string | null; nodes: number; examples: string[] }[];
  file: string;
}

async function open(browser: Browser, theme: Theme, w: number, h: number) {
  const opts: BrowserContextOptions = {
    viewport: { width: w, height: h },
    deviceScaleFactor: 2,
    colorScheme: theme,
    isMobile: w < 768,
    hasTouch: w < 768,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    reducedMotion: 'reduce',
  };
  const context = await browser.newContext(opts);
  const page = await context.newPage();
  page.on('pageerror', (e) => {
    throw e;
  });
  await fixClock(page);
  return { context, page };
}

async function audit(page: Page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    // biome-ignore lint/suspicious/noExplicitAny: 주입한 axe 전역
    const r = await (window as any).axe.run(document, { resultTypes: ['violations'] });
    type N = { target: string[]; any: { message: string }[] };
    return (r.violations as { id: string; impact: string | null; nodes: N[] }[]).map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.length,
      examples: v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} — ${n.any[0]?.message ?? ''}`),
    }));
  });
}

for (const theme of ['light', 'dark'] as const) {
  for (const vp of VIEWPORTS) {
    for (const s of SCENES) {
      if (vp.w !== 390 && !ALL_WIDTH_SCENES.has(s.name)) continue;
      test(`${s.name} ${theme} ${vp.w}`, async ({ browser }) => {
        const { context, page } = await open(browser, theme, vp.w, vp.h);
        await mockSupabase(page, s.mock);
        await page.goto(s.url);
        await page.waitForLoadState('networkidle');
        await page.evaluate(() => document.fonts.ready);
        if (s.act) await s.act(page);
        // 429는 재시도 가능 오류라 자동 재시도가 끝난 뒤 오류 화면이 뜬다
        if (s.name === 'error') await page.getByRole('button', { name: '다시 시도' }).waitFor({ timeout: 15_000 });
        const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        const axe = await audit(page);
        mkdirSync(OUT, { recursive: true });
        const file = `${s.name}-${theme}-${vp.w}.png`;
        await page.screenshot({ path: new URL(file, OUT).pathname, fullPage: Boolean(s.full) });
        const row: Row = { scene: s.name, theme, width: vp.w, overflowPx, axe, file };
        appendFileSync(new URL('qa-report.jsonl', OUT), `${JSON.stringify(row)}\n`);
        await context.close();
        expect(overflowPx, '가로 넘침').toBeLessThanOrEqual(0);
        expect(axe, 'axe 위반').toEqual([]);
      });
    }
  }
}

test('키보드: 탭으로 종류 바로가기와 카드에 닿고 Enter로 상세를 연다', async ({ browser }) => {
  const { context, page } = await open(browser, 'light', 390, 844);
  await mockSupabase(page);
  await page.goto('/?at=11440');
  await page.getByText('테스트 로스터리').waitFor();
  const visited: string[] = [];
  let opened = false;
  for (let i = 0; i < 40 && !opened; i++) {
    await page.keyboard.press('Tab');
    const f = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return null;
      const cs = getComputedStyle(el);
      const after = getComputedStyle(el, '::after');
      return {
        name: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30),
        tag: el.tagName,
        ring: cs.outlineStyle !== 'none' || after.outlineStyle !== 'none' || cs.boxShadow !== 'none',
      };
    });
    if (!f) continue;
    visited.push(`${f.tag}:${f.name}${f.ring ? '' : ' (포커스 표시 없음)'}`);
    if (f.name.includes('테스트 겨울 빛 축제')) {
      await page.keyboard.press('Enter');
      await page.getByRole('dialog', { name: '테스트 겨울 빛 축제' }).waitFor();
      opened = true;
      await page.screenshot({ path: new URL('keyboard-detail-light-390.png', OUT).pathname });
      await page.keyboard.press('Escape');
      await page.getByRole('dialog', { name: '테스트 겨울 빛 축제' }).waitFor({ state: 'hidden' });
      // 닫으면 연 카드로 포커스가 돌아온다
      const back = await page.evaluate(() => document.activeElement?.textContent ?? '');
      visited.push(`닫은 뒤 포커스: ${back.trim().slice(0, 30)}`);
    }
  }
  writeFileSync(new URL('keyboard.txt', OUT), `${visited.join('\n')}\n`);
  await context.close();
  expect(opened).toBe(true);
  expect(visited.filter((v) => v.includes('포커스 표시 없음'))).toEqual([]);
});
