import { QueryClientProvider, QueryObserver, type QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { createQueryClient, useChange } from "./query";

it("does not take an answer from before a change for a new one", async () => {
  const client = createQueryClient();
  let answer = (_value: string) => {};
  const slow = new Promise<string>((resolve) => (answer = resolve));
  const queryKey = ["results"];
  void client.prefetchQuery({ queryKey, queryFn: () => slow });
  await client.invalidateQueries();
  answer("before the change");
  await slow;
  expect(await client.fetchQuery({ queryKey, queryFn: () => "after the change" })).toBe("after the change");
  expect(client.getQueryData(queryKey)).toBe("after the change");
});

it("does not take it either when its page has opened meanwhile", async () => {
  const client = createQueryClient();
  let answer = (_value: string) => {};
  const slow = new Promise<string>((resolve) => (answer = resolve));
  const answers = [slow, Promise.resolve("after the change")];
  const query = { queryKey: ["runs"], queryFn: () => answers.shift()! };
  void client.prefetchQuery(query);
  const close = new QueryObserver(client, query).subscribe(() => {});
  await client.invalidateQueries();
  answer("before the change");
  await slow;
  expect(client.getQueryData(query.queryKey)).toBe("after the change");
  close();
});

/** A client with a page that shows `list`; its second answer comes when `reload` is called. */
function openPage() {
  const client = createQueryClient();
  let reload = (_value: string) => {};
  const second = new Promise<string>((resolve) => (reload = resolve));
  client.setQueryData(["list"], "before");
  const close = new QueryObserver(client, { queryKey: ["list"], queryFn: () => second }).subscribe(() => {});
  return { client, reload, close };
}

const hookFor = (client: QueryClient, show?: (client: QueryClient, answer: string) => void) =>
  renderHook(() => useChange(() => Promise.resolve("answer"), show), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  }).result;

it("makes everything but the configuration out of date, and is done once the page is loaded again", async () => {
  const { client, reload, close } = openPage();
  client.setQueryData(["log"], "before");
  client.setQueryData(["config"], "before");
  const change = hookFor(client);
  let done = false;
  let finished = Promise.resolve();
  await act(async () => {
    finished = change.current.mutateAsync().then(() => void (done = true));
    await new Promise((resolve) => setTimeout(resolve, 20));
  });
  expect(client.getQueryState(["log"])?.isInvalidated).toBe(true);
  expect(client.getQueryState(["config"])?.isInvalidated).toBe(false);
  expect(done).toBe(false);
  reload("after");
  await act(() => finished);
  expect(client.getQueryData(["list"])).toBe("after");
  close();
});

it("shows the server's answer without waiting for the rest", async () => {
  const { client, reload, close } = openPage();
  client.setQueryData(["log"], "before");
  const change = hookFor(client, (shown, answer) => void shown.setQueryData(["detail"], answer));
  await act(() => change.current.mutateAsync());
  expect(client.getQueryData(["detail"])).toBe("answer");
  expect(client.getQueryData(["list"])).toBe("before");
  expect(client.getQueryState(["log"])?.isInvalidated).toBe(true);
  reload("after");
  close();
});
