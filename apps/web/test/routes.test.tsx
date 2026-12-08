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
  beforeEach(() => localStorage.clear());

  it('홈: 위치가 없으면 기준 위치부터 묻는다', async () => {
    await renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: '어디 근처에서 놀까요?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '현재 위치로 찾기' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '지역 직접 고르기' })).toBeInTheDocument();
  });

  it('홈: 마지막으로 고른 지역으로 연다(현재 위치는 기억하지 않는다)', async () => {
    localStorage.setItem('now.lastArea', '11440');
    const router = await renderAt('/');
    expect(router.state.matches.at(-1)?.search).toEqual({ at: '11440' });
    expect(await screen.findByRole('heading', { level: 1, name: /뭐 하고 싶어요/ })).toBeInTheDocument();
    expect(screen.getAllByText(/서울 마포구/).length).toBeGreaterThan(0);
  });

  it('홈: 연결 설정이 없으면 다시 시도 없이 오류를 알린다', async () => {
    await renderAt('/?at=11440');
    expect((await screen.findAllByText('서비스 연결 설정이 없어요')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: '다시 시도' })).toBeNull();
  });

  it('탐색: 잘못된 분류·반경은 버리고 연다', async () => {
    const router = await renderAt('/explore?at=11440&cat=nope&r=750');
    expect(router.state.matches.at(-1)?.search).toEqual({ at: '11440' });
    expect(await screen.findByRole('heading', { level: 1, name: /서울 마포구 근처/ })).toBeInTheDocument();
  });

  it('탐색: 위치가 없으면 위치를 고르게 한다', async () => {
    await renderAt('/explore');
    expect(await screen.findByText('기준 위치가 없어요')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '위치 정하기' })).toBeInTheDocument();
  });

  it('공유 주소는 값을 JSON으로 감싸지 않는다', async () => {
    const router = await renderAt('/explore?at=11440&cat=cafe&r=2000');
    expect(router.state.matches.at(-1)?.search).toEqual({ at: '11440', cat: 'cafe', r: 2000 });
    expect(router.state.location.href).toBe('/explore?at=11440&cat=cafe&r=2000');
    const near = router.buildLocation({ to: '/', search: { near: '37.557,126.923' } });
    expect(near.href).toBe('/?near=37.557%2C126.923');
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
