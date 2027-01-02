import { useRef } from "react";
import { useQueryClient, type FetchQueryOptions } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useWhenIdle } from "@membership/client/idle";
import { roundsQuery } from "@/modules/check/api";
import { experimentsQuery, runsQuery } from "@/modules/experiments/api";
import { homeQuery } from "@/modules/home/api";
import { resultsQuery } from "@/modules/results/api";
import { teamQuery } from "@/modules/team/api";
import { NAVIGATION } from "./navigation";

const QUERIES = [
  homeQuery,
  roundsQuery,
  resultsQuery,
  experimentsQuery,
  runsQuery,
  teamQuery,
] as FetchQueryOptions[];

/**
 * Loads the pages of the sidebar ahead, so that they open at once. After a
 * change their data is loaded again, and no page opens with what was true before.
 */
export function PreloadPages() {
  const router = useRouter();
  const client = useQueryClient();
  const code = useRef(false);
  useWhenIdle(() => {
    for (const query of QUERIES) {
      const state = client.getQueryState(query.queryKey);
      // One that failed waits until its page is opened; otherwise it would be tried forever.
      if (!state || (state.isInvalidated && state.status !== "error"))
        void client.prefetchQuery<unknown>(query);
    }
    if (code.current) return;
    code.current = true;
    for (const { href } of NAVIGATION) void router.preloadRoute({ to: href });
  });
  return null;
}
