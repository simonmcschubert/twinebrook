import { queryOptions, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { z } from "zod";
import type {
  AdminExperiment,
  AdminExperimentList,
  ExperimentInput,
  StatementList,
  statementSchema,
} from "@membership/shared/api/admin";
import type { Dimension } from "@membership/shared/dimensions";
import { api } from "@membership/client/api";
import { refreshAll, useChange } from "@membership/client/query";

export type StatementInput = z.input<typeof statementSchema>;

export const statementsQuery = queryOptions({
  queryKey: ["content", "statements"],
  queryFn: ({ signal }) => api.get<StatementList>("/content/statements", undefined, { signal }),
});

export const experimentsQuery = queryOptions({
  queryKey: ["content", "experiments"],
  queryFn: ({ signal }) => api.get<AdminExperimentList>("/content/experiments", undefined, { signal }),
});

const showStatements = (client: QueryClient, list: StatementList) =>
  void client.setQueryData(statementsQuery.queryKey, list);

/** Creates a statement, or changes the one with `id`. */
export const useSaveStatement = (id?: string) =>
  useChange(
    (input: StatementInput) =>
      id
        ? api.put<StatementList>(`/content/statements/${id}`, input)
        : api.post<StatementList>("/content/statements", input),
    showStatements,
  );

export const useDeleteStatement = (id: string) =>
  useChange(() => api.delete<StatementList>(`/content/statements/${id}`), showStatements);

/** The statements of one dimension in their order. */
export const inDimension = ({ statements }: StatementList, dimension: Dimension) =>
  statements.filter((statement) => statement.dimension === dimension).sort((a, b) => a.position - b.position);

/** Saves a new order; the list shows it at once. */
export function useOrderStatements(dimension: Dimension) {
  const queryClient = useQueryClient();
  const key = statementsQuery.queryKey;
  return useMutation({
    mutationFn: (ids: string[]) => api.put<StatementList>("/content/statements/order", { dimension, ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: key });
      const before = queryClient.getQueryData(key);
      queryClient.setQueryData(
        key,
        (list) =>
          list && {
            statements: list.statements.map((statement) =>
              statement.dimension === dimension
                ? { ...statement, position: ids.indexOf(statement.id) }
                : statement,
            ),
          },
      );
      return { before };
    },
    onError: (_error, _ids, context) => queryClient.setQueryData(key, context?.before),
    onSettled: () => refreshAll(queryClient),
  });
}

export const useSaveExperiment = (id?: string) =>
  useChange(
    (input: ExperimentInput) =>
      id
        ? api.put<AdminExperiment>(`/content/experiments/${id}`, input)
        : api.post<AdminExperiment>("/content/experiments", input),
    (client, experiment) =>
      client.setQueryData(
        experimentsQuery.queryKey,
        (list) =>
          list && {
            experiments: list.experiments.some((entry) => entry.id === experiment.id)
              ? list.experiments.map((entry) => (entry.id === experiment.id ? experiment : entry))
              : [...list.experiments, experiment],
          },
      ),
  );

export const useDeleteExperiment = (id: string) =>
  useChange(
    () => api.delete(`/content/experiments/${id}`),
    (client) =>
      client.setQueryData(
        experimentsQuery.queryKey,
        (list) => list && { experiments: list.experiments.filter((entry) => entry.id !== id) },
      ),
  );
