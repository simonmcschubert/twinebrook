import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { appRoute } from "@/routes/app";
import { homeQuery } from "./api";

export const homeRoutes = [
  createRoute({
    getParentRoute: () => appRoute,
    path: "/",
    loader: ({ context }) => {
      void context.queryClient.prefetchQuery(homeQuery);
    },
    component: lazyRouteComponent(() => import("./home-page"), "HomePage"),
  }),
];
