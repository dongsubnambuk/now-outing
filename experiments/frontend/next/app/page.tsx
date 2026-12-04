import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { regionsQuery } from './server-api';
import { HomeView } from './views';

export const dynamic = 'force-dynamic';

export default async function Page() {
  const qc = new QueryClient();
  await qc.prefetchQuery(regionsQuery());
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <HomeView />
    </HydrationBoundary>
  );
}
