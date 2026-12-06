import { StateView, TopBar } from '@now/ui';
import { createRootRouteWithContext, Link, Outlet } from '@tanstack/react-router';
import type { RouterContext } from '../router.tsx';

export const Route = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  notFoundComponent: NotFound,
  errorComponent: RouteError,
});

function NotFound() {
  return (
    <>
      <TopBar />
      <main className="app-main">
        <h1 className="sr-only">페이지 없음</h1>
        <StateView
          kind="empty"
          title="페이지를 찾지 못했어요"
          description="주소가 바뀌었거나 없는 페이지예요."
          action={
            <Link to="/" className="now-btn now-btn--secondary now-btn--md">
              처음으로
            </Link>
          }
        />
      </main>
    </>
  );
}

function RouteError() {
  return (
    <>
      <TopBar />
      <main className="app-main">
        <h1 className="sr-only">오류</h1>
        <StateView kind="error" />
      </main>
    </>
  );
}
