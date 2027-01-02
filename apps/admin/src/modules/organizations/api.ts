import { keepPreviousData, queryOptions, useQuery, type QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type {
  adminInviteSchema,
  newOrganizationSchema,
  OrganizationDetail,
  OrganizationRow,
  updateOrganizationSchema,
} from "@membership/shared/api/admin";
import type { Page } from "@membership/shared/api/common";
import { api } from "@membership/client/api";
import { useChange } from "@membership/client/query";
import { pageRange } from "@/lib/search";
import type { OrganizationSearch } from "./filters";

export const organizationsQuery = (search: OrganizationSearch) => {
  const query = { q: search.q, state: search.state, ...pageRange(search.page) };
  return queryOptions({
    queryKey: ["organizations", "list", query],
    queryFn: ({ signal }) => api.get<Page<OrganizationRow>>("/organizations", query, { signal }),
  });
};

export const useOrganizations = (search: OrganizationSearch) =>
  useQuery({ ...organizationsQuery(search), placeholderData: keepPreviousData });

/** Every organization's name, for filters. */
export const useOrganizationNames = () =>
  useQuery({
    queryKey: ["organizations", "names"],
    queryFn: () => api.get<Page<OrganizationRow>>("/organizations", { limit: 200 }),
    staleTime: 300_000,
    select: (page) => page.items.map(({ id, name }) => ({ value: id, label: name })),
  });

export const organizationQuery = (id: string) =>
  queryOptions({
    queryKey: ["organizations", "detail", id],
    queryFn: ({ signal }) => api.get<OrganizationDetail>(`/organizations/${id}`, undefined, { signal }),
  });

const showOrganization = (client: QueryClient, organization: OrganizationDetail) =>
  void client.setQueryData(organizationQuery(organization.id).queryKey, organization);

export const useCreateOrganization = () =>
  useChange(
    (input: z.output<typeof newOrganizationSchema>) => api.post<OrganizationDetail>("/organizations", input),
    showOrganization,
  );

export const useUpdateOrganization = (id: string) =>
  useChange(
    (input: z.output<typeof updateOrganizationSchema>) =>
      api.patch<OrganizationDetail>(`/organizations/${id}`, input),
    showOrganization,
  );

export const useInvite = (id: string) =>
  useChange(
    (input: z.output<typeof adminInviteSchema>) =>
      api.post<OrganizationDetail>(`/organizations/${id}/members`, input),
    showOrganization,
  );

export const useDeleteOrganization = (id: string) =>
  useChange(
    (confirmName: string) => api.delete(`/organizations/${id}`, { confirmName }),
    (client) => client.removeQueries({ queryKey: organizationQuery(id).queryKey }),
  );
