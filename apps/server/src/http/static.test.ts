import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { get, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { text } from "node:stream/consumers";
import { createAdaptorServer } from "@hono/node-server";
import { afterAll, beforeAll, expect, it } from "vitest";
import { webApp } from "./static";

let root: string;
let server: ReturnType<typeof createAdaptorServer>;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "web-app-"));
  await mkdir(path.join(root, "assets"));
  await writeFile(path.join(root, "assets/app.js"), "plain");
  await writeFile(path.join(root, "assets/app.js.br"), "brotli");
  await writeFile(path.join(root, "assets/app.js.gz"), "gzip");
  await writeFile(path.join(root, "assets/small.js"), "small");
  server = createAdaptorServer({ fetch: webApp(root).fetch });
  await once(server.listen(0, "127.0.0.1"), "listening");
});

afterAll(async () => {
  server.close();
  await rm(root, { recursive: true });
});

it.each([
  ["app.js", "gzip, deflate, br", "br", "brotli"],
  ["app.js", "gzip", "gzip", "gzip"],
  ["app.js", "identity", undefined, "plain"],
  ["small.js", "gzip, br", undefined, "small"],
])("serves %s for accept-encoding %s", async (name, accepted, encoding, body) => {
  // Not fetch, which would decompress.
  const { port } = server.address() as AddressInfo;
  const request = get({
    host: "127.0.0.1",
    port,
    path: `/assets/${name}`,
    headers: { "accept-encoding": accepted },
  });
  const [response] = (await once(request, "response")) as [IncomingMessage];
  expect(await text(response)).toBe(body);
  expect(response.headers).toMatchObject({
    "content-type": expect.stringMatching(/javascript/),
    "cache-control": "public, max-age=31536000, immutable",
    vary: "Accept-Encoding",
  });
  expect(response.headers["content-encoding"]).toBe(encoding);
});
