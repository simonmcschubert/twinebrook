import { createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { DIMENSIONS } from "@membership/shared/dimensions";
import { choiceParam } from "@/lib/search";
import { organizationRoute } from "@/routes/app";
import { roundsQuery } from "./api";

const STEPS = ["intro", ...DIMENSIONS, "review"] as const;

const checkRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/check",
  loader: ({ context }) => {
    void context.queryClient.prefetchQuery(roundsQuery);
  },
  component: lazyRouteComponent(() => import("./check-page"), "CheckPage"),
});

export const questionnaireRoute = createRoute({
  getParentRoute: () => organizationRoute,
  path: "/check/$roundId",
  validateSearch: (search: Record<string, unknown>): { step?: (typeof STEPS)[number] } => ({
    step: choiceParam(STEPS, search.step),
  }),
  component: lazyRouteComponent(() => import("./questionnaire-page"), "QuestionnairePage"),
});

export const checkRoutes = [checkRoute, questionnaireRoute];
