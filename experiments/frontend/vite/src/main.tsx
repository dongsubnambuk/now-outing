// 후보 A: SPA. 데이터는 라우트 loader에서 Query 캐시로 선로딩한다. SSR 없음.
import '@now/ui/styles.css';
import '@now-exp/shared/styles.css';
import {
  activitiesQuery,
  CourseView,
  configureApi,
  courseQuery,
  HomeView,
  type NavAdapter,
  type NavLinkProps,
  NavProvider,
  parseRegionSearch,
  placesQuery,
  RegionView,
  regionsQuery,
  SessionView,
} from '@now-exp/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Link,
  Outlet,
  RouterProvider,
  useRouter,
} from '@tanstack/react-router';
import { StrictMode, useMemo } from 'react';
import { createRoot } from 'react-dom/client';

configureApi(import.meta.env.VITE_API ?? 'http://127.0.0.1:4300');

function NavLink({ href, className, children }: NavLinkProps) {
  return (
    <Link to={href as never} className={className}>
      {children}
    </Link>
  );
}

function Root() {
  const router = useRouter();
  const nav = useMemo<NavAdapter>(
    () => ({
      Link: NavLink,
      navigate: (href) => void router.navigate({ to: href as never }),
      back: () => router.history.back(),
    }),
    [router],
  );
  return (
    <NavProvider value={nav}>
      <Outlet />
    </NavProvider>
  );
}

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({ component: Root });

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  loader: ({ context }) => context.queryClient.ensureQueryData(regionsQuery()),
  component: HomeView,
});

const regionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/r/$region',
  validateSearch: parseRegionSearch,
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(placesQuery(params.region)),
      context.queryClient.ensureQueryData(activitiesQuery(params.region)),
    ]),
  component: function RegionPage() {
    const { region } = regionRoute.useParams();
    const search = regionRoute.useSearch();
    const navigate = regionRoute.useNavigate();
    return (
      <RegionView
        region={region}
        search={search}
        onSearchChange={(next) => void navigate({ search: next, replace: true })}
      />
    );
  },
});

const sessionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/j/$token',
  component: function SessionPage() {
    const { token } = sessionRoute.useParams();
    return <SessionView token={token} />;
  },
});

const courseRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/c/$id',
  loader: ({ context, params }) => context.queryClient.ensureQueryData(courseQuery(params.id)).catch(() => null),
  component: function CoursePage() {
    const { id } = courseRoute.useParams();
    return <CourseView id={id} />;
  },
});

const queryClient = new QueryClient();
const router = createRouter({
  routeTree: rootRoute.addChildren([indexRoute, regionRoute, sessionRoute, courseRoute]),
  context: { queryClient },
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}

const el = document.getElementById('root');
if (!el) throw new Error('#root 없음');
createRoot(el).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
