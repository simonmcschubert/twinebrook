import { queryOptions, useMutation } from "@tanstack/react-query";
import type { z } from "zod";
import type {
  AdminList,
  EmailIntegration,
  EmailSettings,
  newAdminSchema,
  Settings,
} from "@membership/shared/api/admin";
import type { AdminRole } from "@membership/shared/roles";
import { api } from "@membership/client/api";
import { useChange } from "@membership/client/query";

export const adminsQuery = queryOptions({
  queryKey: ["admins", "list"],
  queryFn: ({ signal }) => api.get<AdminList>("/admins", undefined, { signal }),
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: ({ signal }) => api.get<Settings>("/settings", undefined, { signal }),
});

export type AdminChange =
  | { type: "add"; admin: z.output<typeof newAdminSchema> }
  | { type: "role"; id: string; role: AdminRole }
  | { type: "remove"; id: string };

export const useChangeAdmins = () =>
  useChange((change: AdminChange): Promise<unknown> =>
    change.type === "add"
      ? api.post<AdminList>("/admins", change.admin)
      : change.type === "role"
        ? api.patch<AdminList>(`/admins/${change.id}`, { role: change.role })
        : api.delete(`/admins/${change.id}`),
  );

export const useSaveSettings = () =>
  useChange(
    (settings: Settings) => api.put<Settings>("/settings", settings),
    (client, settings) => client.setQueryData(settingsQuery.queryKey, settings),
  );

export const emailQuery = queryOptions({
  queryKey: ["integrations", "email"],
  queryFn: ({ signal }) => api.get<EmailIntegration>("/integrations/email", undefined, { signal }),
});

/** Saves the settings; `null` goes back to those of the server. */
export const useChangeEmail = () =>
  useChange(
    (settings: EmailSettings | null) =>
      settings
        ? api.put<EmailIntegration>("/integrations/email", settings)
        : api.delete<EmailIntegration>("/integrations/email"),
    (client, email) => client.setQueryData(emailQuery.queryKey, email),
  );

export function useTestEmail() {
  return useMutation({ mutationFn: () => api.post("/integrations/email/test") });
}
