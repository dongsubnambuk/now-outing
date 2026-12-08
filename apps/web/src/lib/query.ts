import { isRetryable } from '@now/contracts';
import { QueryClient } from '@tanstack/react-query';

/** API 오류에 code가 붙어 오면 계약상 재시도 가능한 것만 재시도한다. 그 외 네트워크 오류는 1회 */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2) return false;
  // 앱 오류가 재시도 여부를 직접 알려 주면 그대로 따른다(features/discovery/api.ts)
  const retryable = (error as { retryable?: unknown } | null)?.retryable;
  if (typeof retryable === 'boolean') return retryable;
  const code = (error as { code?: unknown } | null)?.code;
  if (typeof code === 'string') return isRetryable(code as Parameters<typeof isRetryable>[0]);
  return failureCount < 1;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      // 서버 상태가 권위다. 캐시는 복제본이며 실시간 이벤트가 오면 invalidate한다(docs/04)
      queries: { staleTime: 30_000, retry: shouldRetry, refetchOnWindowFocus: true },
      mutations: { retry: false },
    },
  });
}
