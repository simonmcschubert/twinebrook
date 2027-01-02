import { QueryObserver } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { createQueryClient } from "./query";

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
