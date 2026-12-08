import type { QueryClient } from '@tanstack/react-query';
import { createRouter, parseSearchWith, type RouterHistory, stringifySearchWith } from '@tanstack/react-router';
import { routeTree } from './routeTree.gen.ts';

export interface RouterContext {
  queryClient: QueryClient;
}

export function createAppRouter(queryClient: QueryClient, history?: RouterHistory) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: 'intent',
    scrollRestoration: true,
    // 공유 주소를 읽기 쉽게 둔다(?at=11440&r=2000). 기본 직렬화는 숫자처럼 보이는 문자열을 JSON으로 감싸고(%2211440%22)
    // 손으로 친 ?at=11440을 숫자로 읽는다. 모든 값을 문자열로 받고 라우트 스키마가 변환한다
    parseSearch: parseSearchWith((s) => s),
    stringifySearch: stringifySearchWith(String),
    ...(history ? { history } : {}),
  });
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
