// 실제 로컬 Supabase(pnpm db:start)에 붙는 e2e(T08). 가로채지 않는다: 브라우저 → 로컬 GoTrue·PostgREST → DB.
// 기본 e2e(playwright.config.ts)는 가짜 주소로 빌드한다. 여기서는 로컬 스택 주소·개발용 공개 키로 따로 빌드한다(dist-local).
// 호스팅 Supabase에는 접속하지 않는다.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4520;
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;
const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

function localStack(): { url: string; key: string } {
  const out = execFileSync('pnpm', ['exec', 'supabase', 'status', '-o', 'env', '--workdir', repoRoot], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  });
  const env: Record<string, string> = {};
  for (const line of out.split('\n')) {
    const m = /^([A-Z_]+)="?(.*?)"?$/.exec(line.trim());
    if (m?.[1] && m[2] !== undefined) env[m[1]] = m[2];
  }
  const url = env.API_URL;
  const key = env.PUBLISHABLE_KEY ?? env.ANON_KEY;
  if (!url || !key) throw new Error('로컬 Supabase 스택이 없다. `pnpm db:start` 후 다시 실행한다.');
  return { url, key };
}

const stack = localStack();

export default defineConfig({
  testDir: './e2e-local',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 60_000,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: `http://127.0.0.1:${PORT}`, trace: 'off' },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'], ...(executablePath ? { launchOptions: { executablePath } } : {}) },
    },
  ],
  webServer: {
    command: `pnpm exec vite build --outDir dist-local --emptyOutDir && pnpm exec vite preview --outDir dist-local --host 127.0.0.1 --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: { VITE_SUPABASE_URL: stack.url, VITE_SUPABASE_PUBLISHABLE_KEY: stack.key },
    timeout: 120_000,
  },
});
