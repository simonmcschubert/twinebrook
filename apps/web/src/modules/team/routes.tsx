import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { organizationRoute } from "@/routes/app";
import { teamQuery } from "./api";

export const teamRoutes = [
  createRoute({
    getParentRoute: () => organizationRoute,
    path: "/team",
    loader: ({ context }) => {
      void context.queryClient.prefetchQuery(teamQuery);
    },
    component: lazyRouteComponent(() => import("./team-page"), "TeamPage"),
  }),
];
