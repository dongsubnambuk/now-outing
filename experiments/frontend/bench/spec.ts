// 공통 기능 spec. 세 앱에 같은 시나리오를 돌린다. 사용: node spec.ts [vite|start|next ...]
import { writeFileSync } from 'node:fs';
import { activitiesFor, REGIONS } from '../shared/src/fixture.ts';
import { APPS, type AppName, axePath, chromium, post, resetApi } from './lib.ts';

const names = (process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(APPS)) as AppName[];
const seoul = REGIONS[0];
if (!seoul) throw new Error('fixture');
const cafeCount = activitiesFor(seoul).filter((p) => p.category === 'cafe').length;

const browser = await chromium.launch({ args: ['--no-sandbox'] });
const out: Record<string, { name: string; ok: boolean; detail?: string }[]> = {};

for (const app of names) {
  const base = APPS[app].prod;
  await resetApi();
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
  });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on(
    'console',
    (m) => m.type() === 'error' && !/404|Failed to load resource/.test(m.text()) && errors.push(m.text()),
  );
  const res: { name: string; ok: boolean; detail?: string }[] = [];
  const check = async (name: string, fn: () => Promise<boolean | string>) => {
    try {
      const r = await fn();
      res.push({ name, ok: r === true, detail: typeof r === 'string' ? r : undefined });
    } catch (e) {
      res.push({ name, ok: false, detail: String(e).slice(0, 200) });
    }
  };
  const rows = () => page.locator('ul[aria-label="장소 목록"] > li').count();

  await check('1 홈 진입', async () => {
    await page.goto(base);
    await page.getByRole('heading', { name: '어디서 놀까요?' }).waitFor();
    return (await page.getByRole('link', { name: /예시\)/ }).count()) === 3;
  });
  await check('2 지역 이동 + 목록 100 + 마커 200', async () => {
    await page.getByRole('link', { name: '서울 (예시)' }).click();
    await page.waitForURL(/\/r\/seoul/);
    await page.getByRole('heading', { level: 1, name: '서울 (예시)' }).waitFor();
    const n = await rows();
    const pins = await page.locator('.x-map circle').count();
    return (n === 100 && pins === 200) || `rows=${n} pins=${pins}`;
  });
  await check('3 필터 → URL 동기화', async () => {
    await page.getByRole('button', { name: '카페', exact: true }).click();
    await page.waitForURL(/cat=cafe/);
    await page.waitForFunction(
      (c) => document.querySelectorAll('ul[aria-label="장소 목록"] > li').length === c,
      cafeCount,
    );
    return (await page.getByRole('button', { name: '카페', exact: true }).getAttribute('aria-pressed')) === 'true';
  });
  await check('4 검색어 → URL', async () => {
    await page.getByLabel('이름으로 찾기').fill('01');
    await page.waitForURL(/q=01/);
    return true;
  });
  await check('5 검색 URL 직접 접근(deep link)', async () => {
    await page.goto(`${base}/r/seoul?cat=cafe`);
    await page.waitForFunction(
      (c) => document.querySelectorAll('ul[aria-label="장소 목록"] > li').length === c,
      cafeCount,
    );
    return (await page.getByRole('button', { name: '카페', exact: true }).getAttribute('aria-pressed')) === 'true';
  });
  await check('6 axe(지역 화면) 위반 0', async () => {
    await page.addScriptTag({ path: axePath });
    const v = await page.evaluate(async () => {
      const w = window as unknown as {
        axe: { run: (d: Document, o: object) => Promise<{ violations: { id: string }[] }> };
      };
      const r = await w.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] });
      return r.violations.map((x) => x.id);
    });
    return v.length === 0 || v.join(',');
  });
  await check('7 초대 URL 직접 접근', async () => {
    await page.goto(`${base}/j/demo-0001`);
    await page.getByTestId('session-version').filter({ hasText: '4명 중 1명' }).waitFor();
    return true;
  });
  await check('8 4명 입장·선호 변경 이벤트 반영', async () => {
    await post('/api/test/sessions/demo-0001/script');
    await page.getByTestId('session-version').filter({ hasText: '4명 중 4명' }).waitFor({ timeout: 5000 });
    return true;
  });
  await check('9 연결 끊김 → 재접속 후 최신 스냅샷', async () => {
    const before = await page.getByTestId('session-version').textContent();
    await post('/api/test/sessions/demo-0001/drop');
    await post('/api/test/sessions/demo-0001/burst?n=3&interval=20');
    await page.waitForFunction((b) => {
      const t = document.querySelector('[data-testid="session-version"]')?.textContent ?? '';
      return t !== b && /v(\d+)/.test(t);
    }, before);
    const after = await page.getByTestId('session-version').textContent();
    return `${before} → ${after}`.includes('→') &&
      Number(after.match(/v(\d+)/)?.[1]) >= Number(before.match(/v(\d+)/)?.[1]) + 3
      ? true
      : `${before} → ${after}`;
  });
  await check('10 코스 생성 → 라우트 이동', async () => {
    await page.getByRole('button', { name: '모인 취향으로 코스 만들기' }).click();
    await page.waitForURL(/\/c\/c-1/);
    await page.getByRole('heading', { name: '모인 취향으로 만든 코스 (예시)' }).waitFor();
    return (await page.locator('ol[aria-label="코스 순서"] > li').count()) > 0;
  });
  await check('11 뒤로가기 → 세션(확정 링크)', async () => {
    await page.goBack();
    await page.waitForURL(/\/j\/demo-0001/);
    await page.getByRole('link', { name: '확정된 코스 보기' }).waitFor();
    return true;
  });
  await check('12 코스 URL 직접 접근', async () => {
    const p2 = await ctx.newPage();
    await p2.goto(`${base}/c/c-1`);
    await p2.getByRole('heading', { name: '모인 취향으로 만든 코스 (예시)' }).waitFor();
    await p2.close();
    return true;
  });
  await check('13 없는 코스 → 오류 상태', async () => {
    await page.goto(`${base}/c/nope`);
    await page.getByText('코스를 찾지 못했어요.').waitFor({ timeout: 8000 });
    return true;
  });
  await check('14 콘솔 오류 없음', async () => errors.length === 0 || errors.join(' | ').slice(0, 300));
  out[app] = res;
  await ctx.close();
}
await browser.close();
writeFileSync(
  new URL(`./results/spec-${names.join('-')}.json`, import.meta.url),
  JSON.stringify({ date: new Date().toISOString(), out }, null, 1),
);
for (const [app, res] of Object.entries(out)) {
  console.log(`${app}: ${res.filter((r) => r.ok).length}/${res.length}`);
  for (const r of res) if (!r.ok) console.log('  FAIL', r.name, r.detail ?? '');
}
