// 라우트 검색 파라미터 ↔ 기준 위치. URL이 권위 있는 상태다(ADR-029).
import { originToParams, parseOrigin, resolveOrigin, type SearchOrigin } from '@now/domain';
import { useNavigate } from '@tanstack/react-router';
import { useCallback, useMemo } from 'react';
import { writeLastArea } from './location.ts';

export function useOrigin(search: { at?: string; near?: string }, to: '/' | '/explore' | '/outing/new') {
  const navigate = useNavigate();
  const { at, near } = search;
  const origin = useMemo(() => parseOrigin({ at, near }), [at, near]);
  const resolved = useMemo(() => resolveOrigin(origin), [origin]);
  const setOrigin = useCallback(
    (o: SearchOrigin) => {
      if (o.kind === 'area') writeLastArea(o.code);
      // 다른 기준으로 바꾸면 이전 at/near를 지운다
      navigate({
        to,
        search: (prev: Record<string, unknown>) => ({ ...prev, at: undefined, near: undefined, ...originToParams(o) }),
      });
    },
    [navigate, to],
  );
  return { origin, resolved, setOrigin };
}
