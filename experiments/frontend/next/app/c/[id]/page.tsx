import { dehydrate, HydrationBoundary, QueryClient } from '@tanstack/react-query';
import { courseQuery } from '../../server-api';
import { CourseView } from '../../views';

export const dynamic = 'force-dynamic';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const qc = new QueryClient();
  await qc.prefetchQuery(courseQuery(id));
  return (
    <HydrationBoundary state={dehydrate(qc)}>
      <CourseView id={id} />
    </HydrationBoundary>
  );
}
