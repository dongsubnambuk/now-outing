'use client';
import { type NavAdapter, type NavLinkProps, NavProvider } from '@now-exp/shared/nav';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useMemo, useState } from 'react';

function NavLink({ href, className, children }: NavLinkProps) {
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [queryClient] = useState(() => new QueryClient());
  const nav = useMemo<NavAdapter>(
    () => ({ Link: NavLink, navigate: (href) => router.push(href), back: () => router.back() }),
    [router],
  );
  return (
    <QueryClientProvider client={queryClient}>
      <NavProvider value={nav}>{children}</NavProvider>
    </QueryClientProvider>
  );
}
