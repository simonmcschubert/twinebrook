import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import type { Plugin, Rolldown } from "vite";

type Options = {
  /** Requests that every signed-in page needs first, below /api/v1. */
  always: string[];
  /**
   * What a page needs besides: its module, and its requests when the address
   * has no query. Only requests that change nothing and that the page really
   * makes, with exactly the same address.
   */
  pages: { path: string; module: string; requests?: string[] }[];
  /** The sign-in page: shown when there is no session. */
  signIn?: { path: string; module: string };
  /** Other pages without a session: they ask for nothing early. */
  outside?: string[];
};

/**
 * Lets a built app show its first page sooner.
 *
 * - Everything that page needs is asked for at once. Otherwise the browser
 *   finds out step by step: first the app, then who is signed in, then the
 *   page's code, then its data. A small script in the head does it, and the
 *   API client picks up the answers (src/early.ts).
 * - The code that every page needs comes in two files instead of twenty.
 * - Files are stored compressed next to the originals, as small as possible;
 *   the server only has to pick one (apps/server/src/http/static.ts).
 */
export function fastStart(options: Options): Plugin {
  let root = "";
  let outDir = "";
  return {
    name: "fast-start",
    apply: "build",
    enforce: "post",
    config: () => ({
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: [
                { name: "vendor", tags: ["$initial"], test: /node_modules/, priority: 2 },
                { name: "app", tags: ["$initial"], priority: 1 },
              ],
            },
          },
        },
      },
    }),
    configResolved(config) {
      root = config.root;
      outDir = path.resolve(root, config.build.outDir);
    },
    generateBundle(_, bundle) {
      const html = bundle["index.html"];
      if (html?.type !== "asset") throw new Error("fast-start: there is no index.html");
      const source = earlyScript(options, root, bundle);
      const hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
      const fileName = `assets/early-${hash}.js`;
      this.emitFile({ type: "asset", fileName, source });
      html.source = String(html.source).replace(
        "<head>",
        `<head>\n    <script async src="/${fileName}"></script>`,
      );
    },
    async closeBundle() {
      const assets = path.join(outDir, "assets");
      const names = (await readdir(assets)).filter((name) => /\.(js|css)$/.test(name));
      await Promise.all(names.map((name) => compress(path.join(assets, name))));
    },
  };
}

async function compress(file: string) {
  const content = await readFile(file);
  // One packet holds it anyway.
  if (content.length < 1024) return;
  const params = { [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY };
  await Promise.all([
    promisify(brotliCompress)(content, { params }).then((data) => writeFile(`${file}.br`, data)),
    promisify(gzip)(content, { level: 9 }).then((data) => writeFile(`${file}.gz`, data)),
  ]);
}

/** The files a page's module needs that the HTML does not already ask for. */
function filesOf(module: string, root: string, bundle: Rolldown.OutputBundle): string[] {
  const chunks = Object.values(bundle).filter((file) => file.type === "chunk");
  const collect = (chunk: Rolldown.OutputChunk, into: Set<string>) => {
    if (into.has(chunk.fileName)) return into;
    into.add(chunk.fileName);
    for (const name of chunk.imports) {
      const next = bundle[name];
      if (next?.type === "chunk") collect(next, into);
    }
    return into;
  };
  const first = new Set<string>();
  for (const chunk of chunks) if (chunk.isEntry) collect(chunk, first);
  const page = chunks.find((chunk) => chunk.facadeModuleId === path.join(root, module));
  if (!page) throw new Error(`fast-start: ${module} is not loaded on demand`);
  return [...collect(page, new Set())].filter((name) => !first.has(name)).map((name) => `/${name}`);
}

function earlyScript(
  { always, pages, signIn, outside = [] }: Options,
  root: string,
  bundle: Rolldown.OutputBundle,
) {
  const files = (module: string) => filesOf(module, root, bundle);
  const data = {
    always,
    pages: Object.fromEntries(
      pages.map((page) => [page.path, { files: files(page.module), requests: page.requests ?? [] }]),
    ),
    signIn: signIn && { path: signIn.path, files: files(signIn.module) },
    outside,
  };
  return `(() => {
  // The app was faster (early.ts) and asks for everything itself.
  if (window.earlyRequests) return;
  const { always, pages, signIn, outside } = ${JSON.stringify(data)};
  const load = (files) => {
    for (const href of files)
      document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", crossOrigin: "", href }));
  };
  if (location.pathname === signIn?.path) return load(signIn.files);
  if (outside.includes(location.pathname)) return;
  const page = Object.hasOwn(pages, location.pathname) ? pages[location.pathname] : undefined;
  if (page) load(page.files);
  // Read to the end, also when nobody takes it: an unread answer keeps its connection busy.
  const ask = async (path) => {
    try {
      const answer = await fetch("/api/v1" + path, { headers: { accept: "application/json" } });
      return new Response(await answer.text(), { status: answer.status, headers: answer.headers });
    } catch {}
  };
  const requests = [...always, ...(page && !location.search ? page.requests : [])];
  window.earlyRequests = new Map(requests.map((path) => ["/api/v1" + path, ask(path)]));
  if (signIn) window.earlyRequests.get("/api/v1" + always[0]).then((answer) => answer?.status === 401 && load(signIn.files));
})();
`;
}
