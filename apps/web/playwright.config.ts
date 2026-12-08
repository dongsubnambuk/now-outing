import { defineConfig, devices } from '@playwright/test';

const PORT = 4510;
// 로컬 원격 컨테이너는 사전 설치 Chromium을 쓴다(PW_CHROMIUM_PATH). CI는 playwright install로 받은 브라우저를 쓴다
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  projects: [
    {
      name: 'mobile-chromium',
      use: { ...devices['Pixel 7'], ...(executablePath ? { launchOptions: { executablePath } } : {}) },
    },
  ],
  // 빌드 결과물(dist)을 정적 SPA로 띄워 deep link를 확인한다
  webServer: {
    command: `pnpm build && pnpm preview --port ${PORT} --strictPort`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    // e2e 전용 가짜 연결 값. 이 주소로 가는 요청은 테스트가 가로채 테스트 fixture로 답한다(e2e/support.ts).
    // 실제 키가 아니며, 실제 서버로는 요청이 나가지 않는다
    env: { VITE_SUPABASE_URL: 'https://e2e.supabase.test', VITE_SUPABASE_PUBLISHABLE_KEY: 'e2e-test-only-key' },
    timeout: 120_000,
  },
});
