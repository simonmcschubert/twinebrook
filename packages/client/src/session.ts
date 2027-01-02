import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

/** Between the windows of one app: who is signed in, or "" after a sign-out. */
const CHANNEL = "session";

export function announceIdentity(identity: string) {
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(identity);
  channel.close();
}

/**
 * Whether the app still belongs to the person it was opened for. Otherwise, e.g.
 * after a sign-in in another window, it starts again. Show nothing until then:
 * everything loaded so far is of the person before. `identity` is everything
 * that decides what the person may see. After a sign-out it goes to
 * `signedOutPath`, because starting again could sign the person in again.
 */
export function useSameIdentity(identity: string, signedOutPath: string): boolean {
  const client = useQueryClient();
  const [first] = useState(identity);
  const [current, setCurrent] = useState(identity);
  const same = identity === first && current === first;
  useEffect(() => {
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = ({ data }) => setCurrent(data);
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
    if (same) return;
    if (current) window.location.reload();
    else window.location.assign(signedOutPath);
  }, [same, current, signedOutPath]);
  return same;
}
