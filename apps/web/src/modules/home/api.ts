import { queryOptions } from "@tanstack/react-query";
import type { Home } from "@membership/shared/api/member";
import { api } from "@membership/client/api";

export const homeQuery = queryOptions({ queryKey: ["home"], queryFn: () => api.get<Home>("/home") });
