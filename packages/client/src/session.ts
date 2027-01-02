import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Between the windows of one app: who is signed in, or "" after a sign-out. */
const CHANNEL = "session";

export function announceSignOut() {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage("");
  channel.close();
}

/**
 * Whether the app still belongs to the person it was opened for. Otherwise, e.g.
 * after a sign-in in another window, it starts again. Show nothing until then:
 * everything loaded so far is of the person before. `identity` is everything
 * that decides what the person may see.
 */
export function useSameIdentity(identity: string): boolean {
  const client = useQueryClient();
  const [first] = useState(identity);
  const [replaced, setReplaced] = useState(false);
  const same = identity === first && !replaced;
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({ data }) => {
      if (data !== first) setReplaced(true);
    };
    channel.postMessage(first);
    // A session can also end without a word. Windows side by side get the focus, but never become visible.
    const ask = () => void client.refetchQueries({ queryKey: ["me"] });
    window.addEventListener("focus", ask);
    return () => {
      channel.close();
      window.removeEventListener("focus", ask);
    };
  }, [client, first]);
  useEffect(() => {
    if (!same) window.location.reload();
  }, [same]);
  return same;
}
