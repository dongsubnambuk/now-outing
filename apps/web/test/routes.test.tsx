import { QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { render, screen } from '@testing-library/react';
import { readPublicEnv } from '../src/lib/env.ts';
import { createQueryClient } from '../src/lib/query.ts';
import { createAppRouter } from '../src/router.tsx';

async function renderAt(path: string) {
  const queryClient = createQueryClient();
  const router = createAppRouter(queryClient, createMemoryHistory({ initialEntries: [path] }));
  await router.load();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

describe('라우트', () => {
  it('홈', async () => {
    await renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'NOW' })).toBeInTheDocument();
  });

  it('초대 deep link는 토큰을 화면에 출력하지 않는다', async () => {
    await renderAt('/j/abcDEF_123-x');
    expect(await screen.findByRole('heading', { level: 1, name: '초대 링크' })).toBeInTheDocument();
    expect(document.body.textContent).not.toContain('abcDEF_123-x');
  });

  it('형식이 틀린 토큰은 404', async () => {
    await renderAt('/j/%3Cscript%3E');
    expect(await screen.findByText('페이지를 찾지 못했어요')).toBeInTheDocument();
  });

  it('모르는 경로는 404와 처음으로 링크', async () => {
    await renderAt('/no/such/page');
    expect(await screen.findByText('페이지를 찾지 못했어요')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '처음으로' })).toHaveAttribute('href', '/');
  });
});

describe('공개 환경 변수', () => {
  it('허용 목록의 VITE_ 변수만 받는다', () => {
    expect(
      readPublicEnv({
        MODE: 'test',
        VITE_SUPABASE_URL: 'https://example.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: '',
      }),
    ).toEqual({ VITE_SUPABASE_URL: 'https://example.supabase.co' });
  });

  it('허용 목록 밖 VITE_ 변수는 실패한다(서버 비밀 실수 노출 방지)', () => {
    expect(() => readPublicEnv({ VITE_SUPABASE_SERVICE_ROLE_KEY: 'x' })).toThrow('허용되지 않은');
    expect(() => readPublicEnv({ VITE_TOUR_API_KEY: 'x' })).toThrow();
  });

  it('URL 형식이 틀리면 실패한다', () => {
    expect(() => readPublicEnv({ VITE_SUPABASE_URL: 'not a url' })).toThrow();
  });
});
