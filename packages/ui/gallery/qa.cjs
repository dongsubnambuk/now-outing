// 갤러리 시각·상호작용 QA. 사용: pnpm build 후 node gallery/qa.cjs <출력 디렉터리>
// 사전 설치된 Playwright(전역)와 Chromium을 쓴다. axe-core는 패키지 devDependency.
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../dist-gallery');
const out = path.resolve(process.argv[2] || 'qa-out');
const axePath = require.resolve('axe-core/axe.min.js', { paths: [path.resolve(__dirname, '..')] });
fs.mkdirSync(out, { recursive: true });

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};
const srv = http
  .createServer((q, r) => {
    let p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (p.endsWith('/')) p += 'index.html';
    if (!p.startsWith(root) || !fs.existsSync(p)) {
      r.writeHead(404);
      return r.end();
    }
    r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
    fs.createReadStream(p).pipe(r);
  })
  .listen(4176, '127.0.0.1');
const BASE = 'http://127.0.0.1:4176/';

const views = ['home', 'explore', 'group', 'active', 'states', 'components'];
const themes = ['light', 'dark'];
const viewports = [
  [390, 844, 2],
  [360, 800, 1],
  [320, 640, 1],
  [768, 1024, 1],
  [1440, 900, 1],
];

async function audit(page) {
  return page.evaluate(() => {
    const de = document.documentElement;
    const small = [...document.querySelectorAll('button, a[href], [role=radio]')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.width > 0 && r.height > 0 && (r.height < 44 || r.width < 44) && !e.closest('[hidden],dialog:not([open])')
        );
      })
      .map(
        (e) =>
          `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 16)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`,
      );
    const overflow = [...document.querySelectorAll('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return (
          r.right > innerWidth + 1 &&
          getComputedStyle(e).position !== 'fixed' &&
          !e.closest('.now-hscroll,.now-chipgroup,.g-map')
        );
      })
      .map((e) => e.getAttribute('class') || e.tagName)
      .slice(0, 5);
    const pretendard = [...document.fonts].filter(
      (f) => f.family.includes('Pretendard') && f.status === 'loaded',
    ).length;
    return { hOverflow: de.scrollWidth > de.clientWidth, small, overflow, pretendardFacesLoaded: pretendard };
  });
}

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const report = { browser: browser.version(), date: new Date().toISOString(), render: [], interactions: [] };

  for (const [w, h, dpr] of viewports) {
    for (const theme of themes) {
      const ctx = await browser.newContext({
        viewport: { width: w, height: h },
        deviceScaleFactor: dpr,
        isMobile: w < 800,
        hasTouch: w < 800,
        locale: 'ko-KR',
        timezoneId: 'Asia/Seoul',
        colorScheme: theme,
      });
      for (const v of views) {
        const page = await ctx.newPage();
        const errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
        const extra = v === 'active' ? '&sheet=1' : '';
        await page.goto(`${BASE}?view=${v}&theme=${theme}${extra}`, { waitUntil: 'networkidle' });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(400); // 시트 진입 모션(320ms) 이후
        const m = await audit(page);
        let axe = null;
        if (w === 390) {
          await page.addScriptTag({ path: axePath });
          axe = await page.evaluate(async () => {
            const r = await window.axe.run(document, {
              runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'],
            });
            return r.violations.map((x) => ({
              id: x.id,
              impact: x.impact,
              n: x.nodes.length,
              sample: x.nodes[0].target.join(' '),
            }));
          });
        }
        const name = `${v}-${theme}-${w}`;
        await page.screenshot({ path: `${out}/${name}.png` });
        if (w === 390) await page.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
        report.render.push({ view: v, theme, viewport: `${w}x${h}@${dpr}`, ...m, axe, errors });
        await page.close();
      }
      await ctx.close();
    }
  }

  // ── 상호작용 (390, 라이트·다크) ──
  for (const theme of themes) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      locale: 'ko-KR',
      timezoneId: 'Asia/Seoul',
      colorScheme: theme,
    });
    const page = await ctx.newPage();
    const check = (name, ok, detail = '') => report.interactions.push({ theme, name, ok: !!ok, detail });

    // 1) 재계산 시트: 열기 → 포커스가 시트 안 → 방향키 선택 → CTA 활성 → Esc 닫기 → 여는 버튼으로 포커스 복귀
    await page.goto(`${BASE}?view=active&theme=${theme}`, { waitUntil: 'networkidle' });
    const opener = page.getByRole('button', { name: '남은 코스 다시 맞추기' });
    await opener.click();
    await page.waitForTimeout(400);
    const dlg = page.getByRole('dialog', { name: /남은 코스/ });
    check('시트 열림(dialog, 이름 있음)', await dlg.isVisible());
    check('열린 뒤 포커스가 시트 제목', await page.evaluate(() => document.activeElement?.matches('dialog[open] h2')));
    check(
      '제목 포커스에 링 없음',
      await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle === 'none'),
    );
    const confirmDisabled = await page.getByRole('button', { name: '하나를 골라 주세요' }).isDisabled();
    check('선택 전 확정 버튼 비활성', confirmDisabled);
    await page.getByRole('radio', { name: /그대로 진행/ }).focus();
    await page.keyboard.press('ArrowDown');
    const checked = await page.getByRole('radio', { name: /서점 카페 빼기/ }).getAttribute('aria-checked');
    check('방향키로 선택 이동', checked === 'true', `aria-checked=${checked}`);
    check('선택 후 확정 버튼 활성', await page.getByRole('button', { name: '이걸로 바꾸기' }).isEnabled());
    // 시트 밖(배경)은 inert: 탭으로 빠져나가지 않는다
    for (let i = 0; i < 8; i++) await page.keyboard.press('Tab');
    check(
      'Tab이 시트 밖으로 나가지 않음',
      await page.evaluate(
        () => !!document.activeElement?.closest('dialog[open]') || document.activeElement === document.body,
      ),
    );
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
    check('Esc로 닫힘', !(await dlg.isVisible().catch(() => false)));
    check('닫힌 뒤 여는 버튼으로 포커스 복귀', await opener.evaluate((el) => el === document.activeElement));
    await page.screenshot({ path: `${out}/interaction-active-closed-${theme}.png` });

    // 2) 딤 클릭으로 닫기
    await opener.click();
    await page.waitForTimeout(400);
    await page.mouse.click(195, 40);
    await page.waitForTimeout(350);
    check('딤 클릭으로 닫힘', !(await dlg.isVisible().catch(() => false)));

    // 3) 탐색: 담기 토글 → CTA 숫자 변경, 칩 선택
    await page.goto(`${BASE}?view=explore&theme=${theme}`, { waitUntil: 'networkidle' });
    const add = page.getByRole('button', { name: '독립서점 카페 코스에 담기' });
    await add.click();
    check('담기 토글 aria-pressed', (await add.getAttribute('aria-pressed')) === 'true');
    check('CTA 숫자 3', /3/.test(await page.getByRole('button', { name: /담은 곳으로 코스 만들기/ }).textContent()));
    const chip = page.getByRole('button', { name: '카페', exact: true });
    await chip.click();
    check('칩 선택 aria-pressed', (await chip.getAttribute('aria-pressed')) === 'true');
    const pin = page.getByRole('button', { name: /주말 야시장, 도보 8분/ });
    await pin.click();
    check('지도 핀 선택', (await pin.getAttribute('aria-pressed')) === 'true');

    // 4) 홈 → 탐색 → 뒤로가기
    await page.goto(`${BASE}?view=home&theme=${theme}`, { waitUntil: 'networkidle' });
    const cat = page.getByRole('button', { name: '카페', exact: true });
    await cat.click();
    check('카테고리 선택', (await cat.getAttribute('aria-pressed')) === 'true');
    await page.getByRole('link', { name: '지도로 보기' }).click();
    await page.waitForURL(/view=explore/);
    await page.goBack();
    await page.waitForURL(/view=home/);
    check('뒤로가기로 홈 복귀', /view=home/.test(page.url()));

    // 5) 초대 링크 복사: 권한 허용 → 성공 안내, 거부 → 직접 복사 안내
    const meta = page.locator('.now-invite__meta');
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await page.goto(`${BASE}?view=group&theme=${theme}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '복사', exact: true }).click();
    await meta
      .filter({ hasText: /복사했어요|직접 복사/ })
      .waitFor({ timeout: 3000 })
      .catch(() => {});
    const okText = await meta.textContent();
    const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => '');
    check('복사 성공 안내(role=status)', /복사했어요/.test(okText) && clip.includes('now.example'), okText);
    await ctx.clearPermissions();
    await page.goto(`${BASE}?view=group&theme=${theme}`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException('denied', 'NotAllowedError'));
    });
    await page.getByRole('button', { name: '복사', exact: true }).click();
    await meta
      .filter({ hasText: /직접 복사/ })
      .waitFor({ timeout: 3000 })
      .catch(() => {});
    check('권한 거부 시 직접 복사 안내', /직접 복사/.test(await meta.textContent()), await meta.textContent());

    // 6) reduced-motion: 시트가 이동 없이 열린다
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(`${BASE}?view=active&theme=${theme}`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '남은 코스 다시 맞추기' }).click();
    const tr = await page.locator('dialog.now-sheet').evaluate((el) => getComputedStyle(el).transform);
    check('reduced-motion 시 transform 없음', tr === 'none', tr);
    await ctx.close();
  }

  fs.writeFileSync(`${out}/qa-report.json`, JSON.stringify(report, null, 1));
  await browser.close();
  srv.close();

  for (const r of report.render) {
    const bad =
      r.hOverflow ||
      r.small.length ||
      r.overflow.length ||
      r.axe?.length ||
      r.errors.length ||
      r.pretendardFacesLoaded === 0;
    if (bad)
      console.log(
        'ISSUE',
        r.view,
        r.theme,
        r.viewport,
        JSON.stringify({
          h: r.hOverflow,
          small: r.small,
          ovf: r.overflow,
          axe: r.axe,
          err: r.errors,
          font: r.pretendardFacesLoaded,
        }),
      );
  }
  console.log('render cases', report.render.length);
  for (const i of report.interactions) console.log(i.ok ? 'PASS' : 'FAIL', i.theme, i.name, i.detail);
})();
