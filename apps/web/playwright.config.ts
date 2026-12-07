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
    timeout: 120_000,
  },
});
