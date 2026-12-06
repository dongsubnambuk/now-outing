import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { Suspense } from 'react';
import { activitiesQuery, placesQuery } from '../../server-api';
import { RegionClient } from '../../views';

// 영업 상태가 바뀌는 데이터라 요청마다 SSR한다(Start와 같은 조건)
export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ region: string }> }) {
  const { region } = await params;
  const qc = new QueryClient();
  await Promise.all([qc.prefetchQuery(placesQuery(region)), qc.prefetchQuery(activitiesQuery(region))]);
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <Suspense>
        <RegionClient region={region} />
      </Suspense>
    </HydrationBoundary>
  );
}
