import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { appRoute } from "@/routes/app";
import { dashboardQuery } from "./api";

const DashboardPage = lazyRouteComponent(() => import("./dashboard-page"), "DashboardPage");

export const routes = [
  createRoute({
    getParentRoute: () => appRoute,
    path: "/",
    loader: ({ context }) => {
      void context.queryClient.prefetchQuery(dashboardQuery);
    },
    component: DashboardPage,
  }),
] as const;
