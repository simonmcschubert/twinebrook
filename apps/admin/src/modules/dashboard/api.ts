import { queryOptions } from "@tanstack/react-query";
import type { AdminDashboard } from "@membership/shared/api/admin";
import { api } from "@membership/client/api";

export const dashboardQuery = queryOptions({
  queryKey: ["dashboard"],
  queryFn: ({ signal }) => api.get<AdminDashboard>("/dashboard", undefined, { signal }),
});
