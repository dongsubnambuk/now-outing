// D1-2 시안 렌더링·자동 점검. 사용: node render.cjs <outDir> <axePath> [C|D|CD]
// prototypes/를 루트로 정적 서버를 띄우고 시안 C/D의 4개 화면을 렌더링한다(768px는 넘침 검사와 스크린샷만). 스크린샷, 가로 넘침, 터치 영역, axe 결과를 기록한다.
const { chromium, devices } = require('playwright');
const http = require('http'); const fs = require('fs'); const path = require('path');
const root = path.resolve(__dirname, '..'); const out = process.argv[2]; const axePath = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const srv = http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
}).listen(4174, '127.0.0.1');
const only = process.argv[4]; const dirs = Object.fromEntries(Object.entries({ C: 'd1-directions-v2/c-daily', D: 'd1-directions-v2/d-night' }).filter(([k]) => !only || only.includes(k))); const screens = ['home', 'explore', 'group', 'active'];
(async () => {
  const b = await chromium.launch({ args: ['--no-sandbox'] });
  const report = { browser: b.version(), date: new Date().toISOString(), results: [] };
  for (const [vw, vh, dpr] of [[390, 844, 2], [360, 800, 1], [320, 640, 1], [768, 1024, 1]]) {
    const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' });
    for (const [d, dir] of Object.entries(dirs)) for (const s of screens) {
      const p = await ctx.newPage(); const errors = [];
      p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
      await p.goto(`http://127.0.0.1:4174/${dir}/index.html?s=${s}`, { waitUntil: 'networkidle' });
      const m = await p.evaluate(() => {
        const de = document.documentElement;
        const small = [...document.querySelectorAll('button, a, [role=radio]')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); })
          .map(e => `${(e.getAttribute('aria-label') || e.textContent).trim().slice(0, 18)} ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
        const overflow = [...document.querySelectorAll('body *')].filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.chips,.hscroll,.dates,.hrow,.maparea,.mapbox'); }).map(e => e.getAttribute('class') || e.tagName).slice(0, 5);
        return { scrollW: de.scrollWidth, clientW: de.clientWidth, small, overflow };
      });
      let axe = null;
      if (vw === 390) {
        await p.addScriptTag({ path: axePath });
        axe = await p.evaluate(async () => { const r = await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice'] }); return r.violations.map(v => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0].target.join(' ') })); });
        await p.screenshot({ path: `${out}/${d}-${s}-390.png` });
        await p.screenshot({ path: `${out}/${d}-${s}-390-full.png`, fullPage: true });
      }
      if (vw === 768) await p.screenshot({ path: `${out}/${d}-${s}-768.png` });
      if (vw === 320) await p.screenshot({ path: `${out}/${d}-${s}-320.png` });
      report.results.push({ dir: d, screen: s, viewport: `${vw}x${vh}`, hOverflow: m.scrollW > m.clientW, ...m, axe, errors });
      await p.close();
    }
    await ctx.close();
  }
  fs.writeFileSync(`${out}/render-report.json`, JSON.stringify(report, null, 1));
  await b.close(); srv.close();
  for (const r of report.results) console.log(r.dir, r.screen, r.viewport, 'hOverflow=' + r.hOverflow, 'small=' + r.small.length, r.small.slice(0,4).join(' | '), r.overflow.length ? 'OVF:' + r.overflow : '', r.axe ? 'axe=' + JSON.stringify(r.axe) : '', r.errors.length ? 'ERR' + r.errors : '');
})();
