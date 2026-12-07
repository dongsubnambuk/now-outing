import { tanstackRouter } from '@tanstack/router-plugin/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  // 라우터 플러그인은 react 플러그인보다 먼저 둔다(공식 문서). src/routes → src/routeTree.gen.ts 생성
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react()],
  // 브라우저 번들에는 VITE_ 접두어 변수만 들어간다. 서버 비밀은 VITE_ 접두어를 붙이지 않는다(.env.example)
  envPrefix: 'VITE_',
  build: { sourcemap: false },
  // 정적 호스팅 SPA fallback: preview 서버는 모르는 경로에 index.html을 돌려준다(appType 'spa' 기본).
  // 실제 호스팅의 fallback 설정은 호스팅 선정 때 같은 e2e로 확인한다
  preview: { host: '127.0.0.1' },
});
