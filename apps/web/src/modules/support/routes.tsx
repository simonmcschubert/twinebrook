import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { organizationRoute } from "@/routes/app";
import { supportQuery } from "./api";

const supportRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/support",
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(supportQuery);
  },
  component: lazyRouteComponent(() => import("./support-page"), "SupportPage"),
});

export const threadRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/support/$id",
  // No loader: reading a thread marks it as read, and links load ahead when pointed at.
  component: lazyRouteComponent(() => import("./thread-page"), "ThreadPage"),
});

export const supportRoutes = [supportRoute, threadRoute];
