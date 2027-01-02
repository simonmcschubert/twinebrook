import { createRoute, lazyRouteComponent, redirect } from "@tanstack/react-router";
import { meQuery } from "@/app/me";
import { safeRedirect } from "@/lib/safe-redirect";
import { textParam } from "@/lib/search";
import { rootRoute } from "./root";

export const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  validateSearch: (search: Record<string, unknown>): { email?: string; redirect?: string } => ({
    email: textParam(search.email),
    redirect: textParam(search.redirect),
  }),
  beforeLoad: async ({ context, search }) => {
    // Signed in already: go on. Always asks the server, the cache may be older than the session.
    const me = await context.queryClient
      .fetchQuery({ ...meQuery, staleTime: 0, retry: false })
      .catch(() => null);
    if (me) throw redirect({ href: safeRedirect(search.redirect), replace: true });
  },
  component: lazyRouteComponent(() => import("./sign-in-page"), "SignInPage"),
});
