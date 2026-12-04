import { HomeView, regionsQuery } from '@now-exp/shared';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/')({
  loader: ({ context }) => context.queryClient.ensureQueryData(regionsQuery()),
  component: HomeView,
});
