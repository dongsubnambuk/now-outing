import { CourseView, courseQuery } from '@now-exp/shared';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/c/$id')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(courseQuery(params.id)).catch(() => null),
  component: CoursePage,
});

function CoursePage() {
  const { id } = Route.useParams();
  return <CourseView id={id} />;
}
