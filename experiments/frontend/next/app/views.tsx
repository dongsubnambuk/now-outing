'use client';
// 공용 화면을 클라이언트 경계로 다시 내보낸다(서버 컴포넌트는 데이터 선로딩만)
import { CourseView, configureApi, HomeView, parseRegionSearch, RegionView, SessionView } from '@now-exp/shared';
import { useSearchParams } from 'next/navigation';

configureApi(process.env.NEXT_PUBLIC_API ?? 'http://127.0.0.1:4300');

export { CourseView, HomeView, SessionView };

export function RegionClient({ region }: { region: string }) {
  const params = useSearchParams();
  const search = parseRegionSearch(Object.fromEntries(params));
  return (
    <RegionView
      region={region}
      search={search}
      onSearchChange={(next) => {
        // Next 문서: 네이티브 history API가 useSearchParams와 동기화된다(서버 왕복 없음)
        const p = new URLSearchParams();
        if (next.cat) p.set('cat', next.cat);
        if (next.q) p.set('q', next.q);
        const s = p.toString();
        window.history.replaceState(null, '', s ? `?${s}` : window.location.pathname);
      }}
    />
  );
}
