import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import type { MemberRow } from "@membership/shared/api/admin";
import type { Page } from "@membership/shared/api/common";
import type { MemberRole } from "@membership/shared/roles";
import { api } from "@membership/client/api";
import { useChange } from "@membership/client/query";
import { pageRange } from "@/lib/search";
import type { MemberSearch } from "./filters";

export const membersQuery = ({ page, ...filters }: MemberSearch) => {
  const query = { ...filters, ...pageRange(page) };
  return queryOptions({
    queryKey: ["members", query],
    queryFn: ({ signal }) => api.get<Page<MemberRow>>("/members", query, { signal }),
  });
};

export const useMembers = (search: MemberSearch) =>
  useQuery({ ...membersQuery(search), placeholderData: keepPreviousData });

export const useMemberActions = (id: string) => ({
  setRole: useChange((role: MemberRole) => api.patch<MemberRow>(`/members/${id}`, { role })),
  resend: useChange(() => api.post(`/members/${id}/resend`)),
  remove: useChange(() => api.delete(`/members/${id}`)),
});
