import { createRoute, lazyRouteComponent, redirect } from "@tanstack/react-router";
import { ApiError } from "@membership/client/api";
import { meQuery } from "@/app/me";
import { textParam } from "@/lib/search";
import { rootRoute } from "./root";

export const adminSignInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/admin-sign-in",
  validateSearch: (search: Record<string, unknown>): { state?: string } => ({
    state: textParam(search.state),
  }),
  beforeLoad: async ({ context, location }) => {
    try {
      await context.queryClient.fetchQuery({ ...meQuery, staleTime: 0 });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401)
        throw redirect({ to: "/sign-in", search: { redirect: location.href } });
      throw error;
    }
  },
  component: lazyRouteComponent(() => import("./admin-sign-in-page"), "AdminSignInPage"),
});
