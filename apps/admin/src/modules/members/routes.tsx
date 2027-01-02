import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { appRoute } from "@/routes/app";
import { membersQuery } from "./api";
import { memberSearch } from "./filters";

const MembersPage = lazyRouteComponent(() => import("./members-page"), "MembersPage");

const membersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: "/members",
  loader: ({ context, location }) => {
    if (!location.searchStr) void context.queryClient.prefetchQuery(membersQuery({}));
  },
  validateSearch: memberSearch,
  component: function MembersRoute() {
    const navigate = membersRoute.useNavigate();
    return (
      <MembersPage
        search={membersRoute.useSearch()}
        onSearch={(search) => void navigate({ search, replace: true })}
      />
    );
  },
});

export const routes = [membersRoute] as const;
