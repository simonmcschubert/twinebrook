import path from "node:path";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fastStart } from "../../packages/client/build/fast-start";

const server = process.env.MEMBERSHIP_SERVER_URL ?? "http://localhost:3040";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    fastStart({
      always: ["/me", "/config"],
      pages: [
        { path: "/", module: "src/modules/home/home-page.tsx", requests: ["/home"] },
        { path: "/check", module: "src/modules/check/check-page.tsx", requests: ["/rounds"] },
        { path: "/results", module: "src/modules/results/results-page.tsx", requests: ["/results"] },
        {
          path: "/experiments",
          module: "src/modules/experiments/experiments-page.tsx",
          requests: ["/experiments", "/runs"],
        },
        { path: "/team", module: "src/modules/team/team-page.tsx", requests: ["/team"] },
      ],
      signIn: { path: "/sign-in", module: "src/routes/sign-in-page.tsx" },
    }),
  ],
  // Separate caches let several dev servers of this project run at once.
  cacheDir: process.env.VITE_CACHE_DIR ?? "node_modules/.vite",
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  server: {
    port: Number(process.env.VITE_PORT ?? 5180),
    strictPort: true,
    allowedHosts: ["admin.localhost"],
    // The server tells the two apps apart by the Host header: keep it.
    proxy: {
      "/api": { target: server, changeOrigin: false },
    },
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 1500,
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
