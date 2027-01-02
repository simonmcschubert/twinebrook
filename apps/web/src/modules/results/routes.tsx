import { createRoute, lazyRouteComponent, notFound } from "@tanstack/react-router";
import { DIMENSIONS } from "@membership/shared/dimensions";
import { choiceParam, idParam } from "@/lib/search";
import { organizationRoute } from "@/routes/app";
import { dimensionQuery, resultsQuery } from "./api";

const resultsRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/results",
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(resultsQuery);
  },
  component: lazyRouteComponent(() => import("./results-page"), "ResultsPage"),
});

export const dimensionRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/results/$dimension",
  params: {
    parse: ({ dimension }) => {
      const known = choiceParam(DIMENSIONS, dimension);
      if (!known) throw notFound();
      return { dimension: known };
    },
    stringify: ({ dimension }) => ({ dimension }),
  },
  validateSearch: (search: Record<string, unknown>): { round?: string } => ({ round: idParam(search.round) }),
  loader: ({ context, params, location }) => {
    if (!location.searchStr)
      void context.queryClient.prefetchQuery(dimensionQuery(params.dimension, undefined));
  },
  component: lazyRouteComponent(() => import("./dimension-page"), "DimensionPage"),
});

export const resultRoutes = [resultsRoute, dimensionRoute];
