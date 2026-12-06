// T01 측정. 사용: node measure.ts <section...>
// section: build | load | lighthouse | filter | realtime | hmr | seo | all
// 결과: results/<section>.json (원시값 + 요약). mock API(지연 100ms) 기준 실험실 측정이다.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import {
  API,
  APPS,
  type AppName,
  buildCmd,
  chromium,
  post,
  ROOT,
  resetApi,
  round,
  startApi,
  startServer,
  stats,
  stopProc,
  waitHttp,
} from './lib.ts';

const RUNS = Number(process.env.RUNS ?? 5);
const APPS_ORDER: AppName[] = ['vite', 'start', 'next'];
const sections = process.argv.slice(2);
const want = (s: string) => sections.includes(s) || sections.includes('all');
const save = (name: string, data: unknown) =>
  writeFileSync(new URL(`./results/${name}.json`, import.meta.url), JSON.stringify(data, null, 1));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const env = {
  date: new Date().toISOString(),
  node: process.version,
  cpus: (await import('node:os')).cpus().length,
  runs: RUNS,
  note: '클라우드 컨테이너(공유 CPU). 절대값보다 같은 조건의 상대 비교로 본다. mock API 지연 100ms',
};

const api = await startApi(100);

// ── 1. 빌드 시간: cold(출력·캐시 삭제) / warm(직전 빌드 캐시 유지) ──
if (want('build')) {
  const raw: Record<string, { cold: number[]; warm: number[] }> = {};
  const clean = (app: AppName) => {
    for (const d of ['dist', '.next', 'node_modules/.vite', '.tanstack'])
      rmSync(`${ROOT}${app}/${d}`, { recursive: true, force: true });
  };
  const build = (app: AppName) => {
    const [bin, ...args] = buildCmd(app) as [string, ...string[]];
    const t0 = performance.now();
    const r = spawnSync(`node_modules/.bin/${bin}`, args, {
      cwd: `${ROOT}${app}`,
      env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1' },
      stdio: 'ignore',
    });
    if (r.status !== 0) throw new Error(`${app} build failed`);
    return performance.now() - t0;
  };
  for (const app of APPS_ORDER) raw[app] = { cold: [], warm: [] };
  for (let i = 0; i < RUNS; i++) {
    for (const app of APPS_ORDER) {
      clean(app);
      raw[app]?.cold.push(build(app));
      raw[app]?.warm.push(build(app));
    }
  }
  const summary = Object.fromEntries(
    Object.entries(raw).map(([a, v]) => [a, { coldMs: stats(v.cold), warmMs: stats(v.warm) }]),
  );
  save('build', { env, raw, summary });
  console.log(
    'build',
    JSON.stringify(
      Object.fromEntries(Object.entries(summary).map(([a, v]) => [a, [round(v.coldMs.p50), round(v.warmMs.p50)]])),
    ),
  );
}

// ── 2. 초기 전송량·JS 크기 (prod, 캐시 없음) ──
async function loadOnce(base: string, path: string) {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
  const page = await ctx.newPage();
  const items: { url: string; type: string; bytes: number; body?: Buffer; phase: 'load' | 'idle' }[] = [];
  let phase: 'load' | 'idle' = 'load';
  page.on('response', async (res) => {
    const req = res.request();
    if (!res.url().startsWith(base)) return; // mock API 응답은 세 앱 공통이라 제외
    const entry = {
      url: res.url().slice(base.length),
      type: req.resourceType(),
      bytes: 0,
      phase,
    } as (typeof items)[number];
    items.push(entry);
    try {
      const b = await res.body();
      entry.bytes = b.length;
      entry.body = b;
    } catch {}
  });
  await page.goto(`${base}${path}`, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
  phase = 'idle';
  await sleep(2500); // 뷰포트 링크 prefetch 등 유휴 시 추가 요청
  await browser.close();
  const sum = (f: (x: (typeof items)[number]) => boolean, g: (x: (typeof items)[number]) => number) =>
    items.filter(f).reduce((a, x) => a + g(x), 0);
  const isJs = (x: (typeof items)[number]) => x.type === 'script' || /\.m?js(\?|$)/.test(x.url);
  const gz = (x: (typeof items)[number]) => (x.body ? gzipSync(x.body, { level: 9 }).length : 0);
  const br = (x: (typeof items)[number]) =>
    x.body ? brotliCompressSync(x.body, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }).length : 0;
  const atLoad = (x: (typeof items)[number]) => x.phase === 'load';
  return {
    requests: items.filter(atLoad).length,
    jsFiles: items.filter((x) => atLoad(x) && isJs(x)).length,
    jsRaw: sum(
      (x) => atLoad(x) && isJs(x),
      (x) => x.bytes,
    ),
    jsGzip: sum((x) => atLoad(x) && isJs(x), gz),
    jsBrotli: sum((x) => atLoad(x) && isJs(x), br),
    htmlRaw: sum(
      (x) => atLoad(x) && x.type === 'document',
      (x) => x.bytes,
    ),
    totalRaw: sum(atLoad, (x) => x.bytes),
    totalGzip: sum(atLoad, gz),
    idleExtraRequests: items.filter((x) => x.phase === 'idle').length,
    idleExtraRaw: sum(
      (x) => x.phase === 'idle',
      (x) => x.bytes,
    ),
    files: items.map((x) => ({ url: x.url, type: x.type, bytes: x.bytes, phase: x.phase })),
  };
}

if (want('load')) {
  const raw: Record<string, Record<string, Awaited<ReturnType<typeof loadOnce>>[]>> = {};
  for (const app of APPS_ORDER) {
    const srv = await startServer(app, 'prod');
    raw[app] = {};
    for (const path of ['/', '/r/seoul']) {
      raw[app][path] = [];
      for (let i = 0; i < RUNS; i++) raw[app][path].push(await loadOnce(APPS[app].prod, path));
    }
    stopProc(srv);
    await sleep(500);
  }
  const summary: Record<string, Record<string, Record<string, number>>> = {};
  for (const [app, paths] of Object.entries(raw)) {
    summary[app] = {};
    for (const [path, runs] of Object.entries(paths)) {
      const pick = (k: keyof (typeof runs)[number]) => stats(runs.map((r) => r[k] as number)).p50;
      summary[app][path] = Object.fromEntries(
        (
          [
            'requests',
            'jsFiles',
            'jsRaw',
            'jsGzip',
            'jsBrotli',
            'htmlRaw',
            'totalRaw',
            'totalGzip',
            'idleExtraRequests',
            'idleExtraRaw',
          ] as const
        ).map((k) => [k, pick(k)]),
      );
    }
  }
  save('load', { env, summary, raw });
  console.log('load', JSON.stringify(summary));
}

// ── 3. Lighthouse (모바일 기본 프로필, simulated throttling) ──
if (want('lighthouse')) {
  const lh = `${ROOT}bench/node_modules/.bin/lighthouse`;
  const raw: Record<string, Record<string, number>[]> = {};
  for (const app of APPS_ORDER) {
    const srv = await startServer(app, 'prod');
    raw[app] = [];
    for (let i = 0; i < RUNS; i++) {
      const out = `/tmp/lh-${app}-${i}.json`;
      execFileSync(
        lh,
        [
          `${APPS[app].prod}/r/seoul`,
          '--quiet',
          '--output=json',
          `--output-path=${out}`,
          '--only-categories=performance',
          '--chrome-flags=--headless=new --no-sandbox --disable-dev-shm-usage',
        ],
        { env: { ...process.env, CHROME_PATH: '/opt/pw-browsers/chromium' }, stdio: 'ignore' },
      );
      const j = JSON.parse(readFileSync(out, 'utf8'));
      const a = j.audits;
      raw[app].push({
        score: j.categories.performance.score * 100,
        fcp: a['first-contentful-paint'].numericValue,
        lcp: a['largest-contentful-paint'].numericValue,
        tbt: a['total-blocking-time'].numericValue,
        si: a['speed-index'].numericValue,
        cls: a['cumulative-layout-shift'].numericValue,
        bytes: a['total-byte-weight'].numericValue,
        lhVersion: Number.parseFloat(j.lighthouseVersion),
      });
    }
    stopProc(srv);
    await sleep(500);
  }
  const summary = Object.fromEntries(
    Object.entries(raw).map(([app, runs]) => [
      app,
      Object.fromEntries(
        ['score', 'fcp', 'lcp', 'tbt', 'si', 'cls', 'bytes'].map((k) => [k, stats(runs.map((r) => r[k] as number))]),
      ),
    ]),
  );
  save('lighthouse', {
    env,
    config: 'lighthouse 13.6.0 기본 모바일(simulated throttling, 4x CPU, slow 4G)',
    summary,
    raw,
  });
  console.log(
    'lighthouse',
    JSON.stringify(
      Object.fromEntries(
        Object.entries(summary).map(([a, s]) => [
          a,
          { lcp: round(s.lcp.p50), tbt: round(s.tbt.p50), score: s.score.p50 },
        ]),
      ),
    ),
  );
}

// ── 4·5. 필터 반응 / 실시간 반영 (prod, 무스로틀 + CPU 4x) ──
async function interactionRuns(app: AppName, kind: 'filter' | 'realtime', cpu: number) {
  const samples: number[] = [];
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  for (let i = 0; i < RUNS; i++) {
    await resetApi();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ko-KR' });
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    if (kind === 'filter') {
      await page.goto(`${APPS[app].prod}/r/seoul`, { waitUntil: 'networkidle' });
      await page.waitForSelector('ul[aria-label="장소 목록"] li');
      const seq = ['카페', '산책', '체험', '놀거리', '행사', '노래방', '전체'];
      for (let k = 0; k < 21; k++) {
        await page.getByRole('button', { name: seq[k % seq.length], exact: true }).click();
        await sleep(cpu > 1 ? 600 : 300);
      }
    } else {
      await page.goto(`${APPS[app].prod}/j/demo-0001`, { waitUntil: 'networkidle' });
      await page.getByTestId('session-version').waitFor();
      await sleep(500);
      await post('/api/test/sessions/demo-0001/burst?n=50&interval=60');
      await page
        .waitForFunction(
          () => (window as unknown as { __nowBench?: { realtime: number[] } }).__nowBench?.realtime.length === 50,
          null,
          { timeout: 30_000 },
        )
        .catch(() => {});
      await sleep(300);
    }
    const got = await page.evaluate(
      (k) => (window as unknown as { __nowBench?: Record<string, number[]> }).__nowBench?.[k] ?? [],
      kind,
    );
    samples.push(...got);
    await ctx.close();
  }
  await browser.close();
  return samples;
}

for (const kind of ['filter', 'realtime'] as const) {
  if (!want(kind)) continue;
  const raw: Record<string, Record<string, number[]>> = {};
  for (const app of APPS_ORDER) {
    const srv = await startServer(app, 'prod');
    raw[app] = {};
    for (const cpu of [1, 4]) raw[app][`cpu${cpu}x`] = await interactionRuns(app, kind, cpu);
    stopProc(srv);
    await sleep(500);
  }
  const summary = Object.fromEntries(
    Object.entries(raw).map(([a, c]) => [a, Object.fromEntries(Object.entries(c).map(([k, v]) => [k, stats(v)]))]),
  );
  save(kind, {
    env,
    method:
      kind === 'filter'
        ? '칩 클릭~다음 페인트(rAF+setTimeout0), 실행당 21회'
        : '서버 sentAt~다음 페인트, 실행당 이벤트 50개(60ms 간격)',
    summary,
    raw,
  });
  console.log(
    kind,
    JSON.stringify(
      Object.fromEntries(
        Object.entries(summary).map(([a, c]) => [
          a,
          Object.fromEntries(Object.entries(c).map(([k, s]) => [k, [round(s.p50), round(s.p95), s.n]])),
        ]),
      ),
    ),
  );
}

// ── 6. 개발 서버: 시작~첫 응답, 첫 화면, HMR ──
if (want('hmr')) {
  const file = `${ROOT}shared/src/views.tsx`;
  const original = readFileSync(file, 'utf8');
  const raw: Record<string, { startMs: number[]; firstPageMs: number[]; hmrMs: number[] }> = {};
  try {
    for (const app of APPS_ORDER) {
      raw[app] = { startMs: [], firstPageMs: [], hmrMs: [] };
      for (let i = 0; i < RUNS; i++) {
        for (const d of ['node_modules/.vite', '.next']) rmSync(`${ROOT}${app}/${d}`, { recursive: true, force: true });
        const t0 = performance.now();
        const srv = await startServer(app, 'dev');
        raw[app].startMs.push(performance.now() - t0);
        const browser = await chromium.launch({ args: ['--no-sandbox'] });
        const page = await browser.newPage();
        const t1 = performance.now();
        await page.goto(`${APPS[app].dev}/`);
        await page.getByRole('heading', { name: '어디서 놀까요?' }).waitFor({ timeout: 120_000 });
        raw[app].firstPageMs.push(performance.now() - t1);
        await sleep(1500);
        for (let k = 0; k < 3; k++) {
          const label = `어디서 놀까요? ${i}-${k}`;
          const t2 = performance.now();
          writeFileSync(file, original.replace('>어디서 놀까요?</PageTitle>', `>${label}</PageTitle>`));
          await page.getByRole('heading', { name: label }).waitFor({ timeout: 30_000 });
          raw[app].hmrMs.push(performance.now() - t2);
          await sleep(800);
        }
        writeFileSync(file, original);
        await browser.close();
        stopProc(srv);
        await sleep(1000);
      }
    }
  } finally {
    writeFileSync(file, original);
  }
  const summary = Object.fromEntries(
    Object.entries(raw).map(([a, v]) => [
      a,
      { startMs: stats(v.startMs), firstPageMs: stats(v.firstPageMs), hmrMs: stats(v.hmrMs) },
    ]),
  );
  save('hmr', {
    env,
    method: '캐시 삭제 후 dev 시작~첫 HTTP 응답, 첫 화면 제목 표시, 공용 views.tsx 문구 수정~DOM 반영(실행당 3회)',
    summary,
    raw,
  });
  console.log(
    'hmr',
    JSON.stringify(
      Object.fromEntries(
        Object.entries(summary).map(([a, s]) => [
          a,
          [round(s.startMs.p50), round(s.firstPageMs.p50), round(s.hmrMs.p50), round(s.hmrMs.p95)],
        ]),
      ),
    ),
  );
}

// ── 7. SEO HTML (JS 없이 받은 HTML) + SSR 응답 시간 ──
if (want('seo')) {
  const out: Record<string, unknown> = {};
  for (const app of APPS_ORDER) {
    const srv = await startServer(app, 'prod');
    const html = await (await fetch(`${APPS[app].prod}/r/seoul`)).text();
    const ttfb: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      const r = await fetch(`${APPS[app].prod}/r/seoul`);
      await r.text();
      ttfb.push(performance.now() - t0);
    }
    out[app] = {
      htmlBytes: Buffer.byteLength(html),
      placeHeadingsInHtml: (html.match(/<h3[^>]*>예시 장소/g) ?? []).length,
      h1InHtml: /<h1[^>]*>[^<]*서울/.test(html),
      title: html.match(/<title>([^<]*)<\/title>/)?.[1] ?? null,
      responseMs: stats(ttfb),
    };
    stopProc(srv);
    await sleep(500);
  }
  save('seo', {
    env,
    method:
      'fetch로 받은 HTML(자바스크립트 실행 없음). responseMs는 HTML 전체 수신까지(서버 SSR + mock API 100ms 포함) 20회',
    out,
  });
  console.log('seo', JSON.stringify(out));
}

stopProc(api);
void API;
void waitHttp;
void existsSync;
