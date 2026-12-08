// 홈·탐색 공용 조각: 기준 위치 버튼, 조회 상태(로딩·오프라인·오류) 표시.
import { Button, StateView } from '@now/ui';
import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { DiscoveryError, type DiscoveryErrorCode } from './api.ts';

export function LocationButton({ label, onClick }: { label: string | null; onClick: () => void }) {
  return (
    <Button
      variant="surface"
      size="sm"
      icon="pin"
      onClick={onClick}
      aria-label={label ? `기준 위치 바꾸기, 지금 ${label}` : '기준 위치 정하기'}
    >
      {label ?? '위치 정하기'}
    </Button>
  );
}

const ERROR_TEXT: Record<DiscoveryErrorCode, { title: string; description: string }> = {
  NOT_CONFIGURED: {
    title: '서비스 연결 설정이 없어요',
    description: '개발 환경 설정(VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY)을 확인해 주세요.',
  },
  NETWORK: { title: '서버에 연결하지 못했어요', description: '인터넷 연결을 확인하고 다시 시도해 주세요.' },
  AUTH_FAILED: { title: '접속을 준비하지 못했어요', description: '잠시 후 다시 시도해 주세요.' },
  RATE_LIMITED: { title: '요청이 많아 잠시 쉬고 있어요', description: '1분쯤 뒤에 다시 시도해 주세요.' },
  INVALID_INPUT: { title: '검색 조건이 올바르지 않아요', description: '지역을 다시 골라 주세요.' },
  INVALID_RESPONSE: {
    title: '받은 정보를 확인하지 못했어요',
    description: '확인되지 않은 정보는 보여 드리지 않아요. 잠시 후 다시 시도해 주세요.',
  },
  SERVER: { title: '정보를 불러오지 못했어요', description: '잠시 후 다시 시도해 주세요.' },
};

/**
 * 조회 결과를 상태별로 그린다. 성공이면 children(data).
 * 오프라인으로 멈춘 조회(fetchStatus 'paused')는 오류가 아니라 오프라인 상태로 보여 준다.
 */
export function QueryView<T>({
  q,
  loading,
  compact,
  children,
}: {
  q: UseQueryResult<T>;
  loading: ReactNode;
  compact?: boolean;
  children: (data: T) => ReactNode;
}) {
  if (q.data !== undefined) return <>{children(q.data)}</>;
  if (q.fetchStatus === 'paused')
    return <StateView kind="offline" compact={compact} description="연결되면 자동으로 다시 불러와요." />;
  if (q.isError) {
    const code = q.error instanceof DiscoveryError ? q.error.code : 'SERVER';
    const t = ERROR_TEXT[code];
    return (
      <StateView
        kind="error"
        compact={compact}
        title={t.title}
        description={t.description}
        action={
          code === 'NOT_CONFIGURED' ? undefined : (
            <Button variant="secondary" size="sm" icon="refresh" loading={q.isFetching} onClick={() => q.refetch()}>
              다시 시도
            </Button>
          )
        }
      />
    );
  }
  return <>{loading}</>;
}
