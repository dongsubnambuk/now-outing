import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // SPA deep link: preview 서버는 모르는 경로에 index.html을 돌려준다(appType 'spa' 기본)
  preview: { host: '127.0.0.1' },
});
