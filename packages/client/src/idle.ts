import { useEffect, useEffectEvent } from "react";
import { useIsFetching } from "@tanstack/react-query";

const QUIET_MS = 300;

/** Runs `task` each time nothing has been loading for a moment: after the first page, and after every change. */
export function useWhenIdle(task: () => void) {
  const loading = useIsFetching() > 0;
  const run = useEffectEvent(task);
  useEffect(() => {
    if (loading) return;
    const timer = setTimeout(() => run(), QUIET_MS);
    return () => clearTimeout(timer);
  }, [loading]);
}
