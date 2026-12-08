// 렌더 QA 공용(T07·T08): 테마·폭별 컨텍스트, axe 검사. 화면 데이터는 테스트 fixture다(e2e/support.ts).
import { createRequire } from 'node:module';
import type { Browser, BrowserContextOptions, Page } from '@playwright/test';
import { fixClock } from './support.ts';

const AXE = createRequire(new URL('../../../packages/ui/package.json', import.meta.url)).resolve('axe-core/axe.min.js');

export type Theme = 'light' | 'dark';

export async function open(browser: Browser, theme: Theme, w: number, h: number) {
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

export async function audit(page: Page) {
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
