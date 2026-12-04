import { activitiesQuery, parseRegionSearch, placesQuery, RegionView } from '@now-exp/shared';
import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/r/$region')({
  validateSearch: parseRegionSearch,
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(placesQuery(params.region)),
      context.queryClient.ensureQueryData(activitiesQuery(params.region)),
    ]),
  component: RegionPage,
});

function RegionPage() {
  const { region } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <RegionView
      region={region}
      search={search}
      onSearchChange={(next) => void navigate({ search: next, replace: true })}
    />
  );
}
