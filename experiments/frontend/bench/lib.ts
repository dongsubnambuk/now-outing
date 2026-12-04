// 측정 공용 도구
import { type ChildProcess, spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
export const { chromium } = require('playwright') as typeof import('playwright');
export const axePath = require.resolve('axe-core/axe.min.js');

export const API = 'http://127.0.0.1:4300';
export const APPS = {
  vite: { prod: 'http://127.0.0.1:4401', dev: 'http://127.0.0.1:4411' },
  start: { prod: 'http://127.0.0.1:4402', dev: 'http://127.0.0.1:4412' },
  next: { prod: 'http://127.0.0.1:4403', dev: 'http://127.0.0.1:4413' },
} as const;
export type AppName = keyof typeof APPS;

export const resetApi = () => fetch(`${API}/api/test/reset`, { method: 'POST' });
export const post = (path: string) => fetch(`${API}${path}`, { method: 'POST' });

export function stats(xs: number[]) {
  const s = [...xs].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))] ?? Number.NaN;
  const mean = s.reduce((a, b) => a + b, 0) / (s.length || 1);
  const sd = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / (s.length || 1));
  return { n: s.length, min: s[0], p50: q(0.5), p95: q(0.95), max: s[s.length - 1], mean, sd };
}
export const round = (x: number, d = 1) => Math.round(x * 10 ** d) / 10 ** d;

// ── 서버 관리 ──

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CMD: Record<AppName, { prod: string[]; dev: string[]; build: string[] }> = {
  vite: {
    prod: ['vite', 'preview', '--port', '4401', '--strictPort', '--host', '127.0.0.1'],
    dev: ['vite', '--port', '4411', '--strictPort', '--host', '127.0.0.1'],
    build: ['vite', 'build'],
  },
  start: {
    prod: ['vite', 'preview', '--port', '4402', '--strictPort', '--host', '127.0.0.1'],
    dev: ['vite', 'dev', '--port', '4412', '--strictPort', '--host', '127.0.0.1'],
    build: ['vite', 'build'],
  },
  next: {
    prod: ['next', 'start', '-p', '4403', '-H', '127.0.0.1'],
    dev: ['next', 'dev', '-p', '4413', '-H', '127.0.0.1'],
    build: ['next', 'build'],
  },
};
const ENV = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NODE_ENV: undefined };

export async function waitHttp(url: string, ms = 60_000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    try {
      const r = await fetch(url);
      if (r.status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`timeout ${url}`);
}

export function runBin(app: AppName, args: string[], opts: { log?: string } = {}): ChildProcess {
  const [bin, ...rest] = args as [string, ...string[]];
  return spawn(`node_modules/.bin/${bin}`, rest, {
    cwd: `${ROOT}${app}`,
    env: ENV as NodeJS.ProcessEnv,
    stdio: opts.log ? ['ignore', 'pipe', 'pipe'] : 'ignore',
    detached: true,
  });
}

export function stopProc(p: ChildProcess) {
  if (p.pid) {
    try {
      process.kill(-p.pid, 'SIGTERM');
    } catch {}
  }
}

export async function startServer(app: AppName, mode: 'prod' | 'dev') {
  const p = runBin(app, CMD[app][mode]);
  await waitHttp(`${APPS[app][mode]}/`);
  return p;
}

export function buildCmd(app: AppName) {
  return CMD[app].build;
}

export async function startApi(latency = 100) {
  const p = spawn('node', ['server/server.ts'], {
    cwd: ROOT,
    env: { ...process.env, LATENCY_MS: String(latency) },
    stdio: 'ignore',
    detached: true,
  });
  await waitHttp(`${API}/api/regions`);
  return p;
}
