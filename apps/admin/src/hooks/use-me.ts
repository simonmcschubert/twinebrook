import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import type { AdminMe } from "@membership/shared/api/admin";
import { api } from "@membership/client/api";

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: () => api.get<AdminMe>("/me"),
  staleTime: 60_000,
  // Someone may have signed out or in in another tab.
  refetchOnWindowFocus: "always",
});

/** The signed-in admin; loaded before any page inside the frame shows. */
export const useMe = () => useSuspenseQuery(meQuery).data;
export const useIsSuperadmin = () => useMe().role === "superadmin";
