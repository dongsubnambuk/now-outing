// 컴포넌트 갤러리(개발·시각 QA 전용). 앱 프레임워크 선택(T01)과 무관하다.
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  plugins: [react()],
  server: { host: '127.0.0.1', port: 4175, strictPort: true },
  preview: { host: '127.0.0.1', port: 4175, strictPort: true },
  build: { outDir: fileURLToPath(new URL('../dist-gallery', import.meta.url)), emptyOutDir: true },
});
