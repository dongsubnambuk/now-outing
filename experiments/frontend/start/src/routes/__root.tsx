import { type NavAdapter, type NavLinkProps, NavProvider } from '@now-exp/shared';
import type { QueryClient } from '@tanstack/react-query';
import { createRootRouteWithContext, HeadContent, Link, Outlet, Scripts, useRouter } from '@tanstack/react-router';
import { useMemo } from 'react';
import appCss from '../app.css?url';

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: 'NOW 실험 · Start' },
    ],
    links: [{ rel: 'stylesheet', href: appCss }],
  }),
  component: RootComponent,
});

function NavLink({ href, className, children }: NavLinkProps) {
  return (
    <Link to={href as never} className={className}>
      {children}
    </Link>
  );
}

function RootComponent() {
  const router = useRouter();
  const nav = useMemo<NavAdapter>(
    () => ({
      Link: NavLink,
      navigate: (href) => void router.navigate({ to: href as never }),
      back: () => router.history.back(),
    }),
    [router],
  );
  return (
    <html lang="ko">
      <head>
        <HeadContent />
      </head>
      <body>
        <NavProvider value={nav}>
          <Outlet />
        </NavProvider>
        <Scripts />
      </body>
    </html>
  );
}
