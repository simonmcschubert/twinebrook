import { QueryClient, type InvalidateOptions, type InvalidateQueryFilters } from "@tanstack/react-query";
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
