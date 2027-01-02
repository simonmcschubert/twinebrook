import { queryOptions, type QueryClient } from "@tanstack/react-query";
import type { AdminThread } from "@membership/shared/api/admin";
import { api } from "@membership/client/api";
import { useChange } from "@membership/client/query";

export const threadQuery = (id: string) =>
  queryOptions({
    queryKey: ["support", id],
    queryFn: ({ signal }) => api.get<AdminThread>(`/support/${id}`, undefined, { signal }),
    refetchInterval: 60_000,
  });

const showThread = (client: QueryClient, thread: AdminThread) =>
  void client.setQueryData(threadQuery(thread.id).queryKey, thread);

export const useReply = (id: string) =>
  useChange((body: string) => api.post<AdminThread>(`/support/${id}/messages`, { body }), showThread);

export const useSetThreadStatus = (id: string) =>
  useChange(
    (status: AdminThread["status"]) => api.patch<AdminThread>(`/support/${id}`, { status }),
    showThread,
  );
