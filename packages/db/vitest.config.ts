import { defineConfig } from 'vitest/config';

// 실제 로컬 Supabase 스택(supabase start)이 떠 있어야 한다. 단위 테스트(pnpm test)에 넣지 않는다.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // 같은 DB를 쓰므로 파일 단위 병렬 실행을 끈다
    fileParallelism: false,
  },
});
