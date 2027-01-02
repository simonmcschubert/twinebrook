import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { api } from "./api";

const answer = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }));
const network = vi.fn(() => answer("network"));

beforeEach(() => {
  vi.stubGlobal("fetch", network);
  vi.spyOn(performance, "now").mockReturnValue(1_000);
  window.earlyRequests = new Map([
    ["/api/v1/me", answer("early me")],
    ["/api/v1/inbox?status=open&limit=50", answer("early inbox")],
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  network.mockClear();
  delete window.earlyRequests;
});

it("uses an early answer once and only for the same address", async () => {
  expect(await api.get("/inbox", { status: "done", limit: 50 })).toBe("network");
  expect(await api.get("/inbox", { status: "open", limit: 50 })).toBe("early inbox");
  expect(network).toHaveBeenCalledTimes(1);
  expect(await api.get("/inbox", { status: "open", limit: 50 })).toBe("network");
});

it("asks again when the early request is old", async () => {
  vi.mocked(performance.now).mockReturnValue(31_000);
  expect(await api.get("/me")).toBe("network");
});

it("forgets the others when an early request failed on the way", async () => {
  window.earlyRequests!.set("/api/v1/me", Promise.resolve(undefined));
  expect(await api.get("/me")).toBe("network");
  expect(await api.get("/inbox", { status: "open", limit: 50 })).toBe("network");
});

it("forgets early answers after a change", async () => {
  await api.post("/runs");
  expect(await api.get("/me")).toBe("network");
});

it("forgets what was asked for without a session", async () => {
  window.earlyRequests!.set("/api/v1/me", answer({ error: { code: "unauthorized" } }, 401));
  await expect(api.get("/me")).rejects.toMatchObject({ status: 401, code: "unauthorized" });
  expect(await api.get("/inbox", { status: "open", limit: 50 })).toBe("network");
});

it("forgets early answers when a later request finds the session ended", async () => {
  network.mockReturnValueOnce(answer({ error: { code: "unauthorized" } }, 401));
  await expect(api.get("/team")).rejects.toMatchObject({ status: 401 });
  expect(await api.get("/me")).toBe("network");
});
