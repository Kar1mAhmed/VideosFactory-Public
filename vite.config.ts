import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Chunks: React and the router change only on upgrades, so they get their own long-cached chunk;
// lib/ is shared by every page, so it loads once as "kit"; shared/ rules likewise; each feature's
// pages are split at the route (src/web/app/pages.ts). The ui/ kit is left to Rollup: the components
// the shell uses go in the first load, the rest load with the pages that use them (and every page
// module is preloaded while the browser is idle, app/preload.ts), so the first load carries no
// dialog, table or picker code it does not show.
const chunkOf = (id: string) => {
  const path = id.replace(/\\/g, "/");
  if (/\/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@remix-run)\//.test(path)) return "vendor";
  if (/\/src\/web\/lib\//.test(path)) return "kit";
  if (/\/shared\//.test(path)) return "shared";
  return undefined;
};

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist/client",
    emptyOutDir: true,
    rollupOptions: { output: { manualChunks: chunkOf } },
  },
  server: {
    proxy: {
      "/api": "http://127.0.0.1:8787",
      "/mcp": "http://127.0.0.1:8787",
    },
  },
});
