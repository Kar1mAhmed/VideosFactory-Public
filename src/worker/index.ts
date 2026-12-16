// The Worker entry: assembles the app (the /api router, the MCP endpoint, the public connect
// page, the dashboard's static files) and runs the cron jobs. No logic lives here.
import { Hono } from "hono";
import { api } from "./api";
import { connectPageRoutes } from "./features/publishing/connect-page.routes";
import { checkKeyCreditsJob } from "./jobs/check-key-credits";
import { publishDue } from "./jobs/publish-due";
import { renewTokensJob } from "./jobs/renew-tokens";
import { storageCleanupJob } from "./jobs/storage-cleanup";
import { syncAllStats } from "./jobs/sync-stats";
import { mcp } from "./mcp/server";
import type { Env } from "./platform/env";
import { errorHandler, healthCheck } from "./platform/http";
import { serveHashedAsset } from "./platform/static-files";

// Must match the second entry of "triggers.crons" in wrangler.jsonc.
const STATS_CRON = "30 */6 * * *";
// Must match the third entry: once a day at 04:15 UTC, delete the R2 files of videos posted everywhere (dry run unless switched on).
const CLEANUP_CRON = "15 4 * * *";

export const app = new Hono<{ Bindings: Env }>();

app.onError(errorHandler);

app.get("/api/health", healthCheck);

app.route("/api", api);
app.route("/mcp", mcp);
app.all("/api/*", (c) => c.json({ error: "No such endpoint." }, 404));

// Public page behind a connect link: a channel owner connects YouTube without a dashboard account.
app.route("/connect", connectPageRoutes);

// The built JS and CSS: a file that is not there answers an uncached 404, never index.html.
app.get("/assets/*", (c) => serveHashedAsset(c.env.ASSETS, c.req.raw));

// Everything else is the dashboard itself (static files, with SPA fallback).
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch: app.fetch,
  // wrangler.jsonc "triggers": every 5 minutes post due publications; every 6 hours read stats and key credits; daily clean R2.
  async scheduled(controller: ScheduledController, env: Env, ctx: ExecutionContext) {
    if (controller.cron === CLEANUP_CRON) {
      ctx.waitUntil(storageCleanupJob(env));
      return;
    }
    if (controller.cron === STATS_CRON) {
      // Keep Instagram and TikTok tokens alive even when nothing is posted, then read stats.
      ctx.waitUntil(renewTokensJob(env));
      ctx.waitUntil(syncAllStats(env));
      ctx.waitUntil(checkKeyCreditsJob(env));
      return;
    }
    ctx.waitUntil(publishDue(env));
  },
} satisfies ExportedHandler<Env>;
