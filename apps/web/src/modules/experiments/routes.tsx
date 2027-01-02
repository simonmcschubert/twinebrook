import { createRoute, lazyRouteComponent, redirect } from "@tanstack/react-router";
import { DIMENSIONS, type Dimension } from "@membership/shared/dimensions";
import { choiceParam } from "@/lib/search";
import { organizationRoute } from "@/routes/app";
import { experimentQuery, experimentsQuery, runQuery, runsQuery } from "./api";

export const experimentsRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/experiments",
  validateSearch: (search: Record<string, unknown>): { dimension?: Dimension } => ({
    dimension: choiceParam(DIMENSIONS, search.dimension),
  }),
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(experimentsQuery);
    void context.queryClient.prefetchQuery(runsQuery);
  },
  component: lazyRouteComponent(() => import("./experiments-page"), "ExperimentsPage"),
});

export const experimentRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/experiments/$id",
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(experimentQuery(params.id));
  },
  component: lazyRouteComponent(() => import("./experiment-page"), "ExperimentPage"),
});

const runsRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/experiments/runs",
  beforeLoad: () => {
    throw redirect({ to: "/experiments", replace: true });
  },
});

export const runRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/experiments/runs/$id",
  loader: ({ context, params }) => {
    void context.queryClient.prefetchQuery(runQuery(params.id));
  },
  component: lazyRouteComponent(() => import("./run-page"), "RunPage"),
});

export const experimentRoutes = [experimentsRoute, experimentRoute, runsRoute, runRoute];
