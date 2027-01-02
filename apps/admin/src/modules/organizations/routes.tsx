import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { appRoute } from "@/routes/app";
import { organizationQuery, organizationsQuery } from "./api";
import { organizationSearch } from "./filters";

const OrganizationPage = lazyRouteComponent(() => import("./organization-page"), "OrganizationPage");
const OrganizationsPage = lazyRouteComponent(() => import("./organizations-page"), "OrganizationsPage");

const organizationsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/organizations",
  loader: ({ context, location }) => {
    if (!location.searchStr) void context.queryClient.prefetchQuery(organizationsQuery({}));
  },
  validateSearch: organizationSearch,
  component: function OrganizationsRoute() {
    const navigate = organizationsRoute.useNavigate();
    return (
      <OrganizationsPage
        search={organizationsRoute.useSearch()}
        onSearch={(search) => void navigate({ search, replace: true })}
      />
    );
  },
});

const organizationRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/organizations/$id",
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(organizationQuery(params.id));
  },
  component: function OrganizationRoute() {
    const { id } = organizationRoute.useParams();
    return <OrganizationPage key={id} id={id} />;
  },
});

export const routes = [organizationsRoute, organizationRoute] as const;
