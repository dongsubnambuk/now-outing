import { defineConfig } from 'vitest/config';

// 실제 로컬 Supabase 스택(pnpm db:start)이 있어야 한다. 단위 테스트(pnpm test)와 분리한다.
// packages/db 통합 테스트와 같은 DB를 쓰므로 루트 pnpm db:test가 그다음에 순서대로 실행한다
export default defineConfig({
  test: {
    environment: 'node',
    include: ['test-int/**/*.int.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
