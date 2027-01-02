import { Hono } from "hono";
import { serveStatic } from "@hono/node-server/serve-static";
import { readFile } from "node:fs/promises";
import path from "node:path";

/**
 * A built web app: hashed assets, and index.html for every page. The build
 * stores the assets compressed too (packages/client/build/fast-start.ts).
 */
export function webApp(root: string) {
  const relativeRoot = path.relative(process.cwd(), root) || ".";
  const app = new Hono();
  app.use(
    "/assets/*",
    serveStatic({
      root: relativeRoot,
      precompressed: true,
      onFound: (_path, c) => {
        c.header("cache-control", "public, max-age=31536000, immutable");
        // Also on a plain answer, so that no cache gives it to browsers that take a compressed one.
        c.header("vary", "Accept-Encoding");
      },
    }),
  );
  app.use("/favicon.svg", serveStatic({ root: relativeRoot }));
  let indexHtml: string | undefined;
  app.get("*", async (c) => {
    if (!c.req.header("accept")?.includes("text/html")) return c.notFound();
    try {
      indexHtml ??= await readFile(path.join(root, "index.html"), "utf8");
    } catch {
      return c.text("The web app is not built. Run `npm run build` or use the Vite dev server.", 503);
    }
    c.header("cache-control", "no-cache");
    return c.html(indexHtml);
  });
  return app;
}
