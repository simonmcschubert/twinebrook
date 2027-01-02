import {
  QueryClient,
  useMutation,
  useQueryClient,
  type InvalidateOptions,
  type InvalidateQueryFilters,
} from "@tanstack/react-query";
import { ApiError } from "./api";

class Client extends QueryClient {
  /**
   * Also stops what is loading for the first time or for other pages. Its answer
   * may be from before the change, and arriving later it would count as new.
   * What a page shows already is asked for again by itself.
   */
  override async invalidateQueries(filters: InvalidateQueryFilters = {}, options?: InvalidateOptions) {
    await this.cancelQueries({
      ...filters,
      predicate: (query) =>
        (!query.isActive() || query.state.data === undefined) && (filters.predicate?.(query) ?? true),
    });
    return super.invalidateQueries(filters, options);
  }
}

export const createQueryClient = () =>
  new Client({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (count, error) => !(error instanceof ApiError && error.status < 500) && count < 2,
      },
      mutations: { retry: false },
    },
  });

/**
 * After a change on the server, everything loaded before is out of date: other
 * pages show it too, in lists, counts and the log. Done once everything shown is
 * loaded again.
 */
export const refreshAll = (client: QueryClient) =>
  client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "config" });

/**
 * A change on the server. It counts as done once everything shown is loaded
 * again. With `show`, which puts the server's answer on the page, nobody waits
 * for the rest.
 */
export function useChange<TData = unknown, TVariables = void>(
  mutationFn: (variables: TVariables) => Promise<TData>,
  show?: (client: QueryClient, answer: TData) => void,
) {
  const client = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: async (answer) => {
      show?.(client, answer);
      const refreshed = refreshAll(client);
      if (!show) await refreshed;
    },
  });
}
