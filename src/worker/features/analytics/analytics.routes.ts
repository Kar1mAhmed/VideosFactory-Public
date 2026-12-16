// HTTP routes of analytics: the stats report and reading stats now.
import { Hono } from "hono";
import type { StatsReport, StatsSyncSummary } from "../../../../shared/contracts/analytics";
import type { AppEnv } from "../../platform/env";
import { readJson } from "../../platform/http";
import { optionalString } from "../../platform/validate";
import { refreshStats, statsReport } from "./analytics.service";
import { statsReportView } from "./analytics.view";

export const routes = new Hono<AppEnv>();

routes.get("/analytics", async (c) =>
  c.json(statsReportView(await statsReport(c.env, c.req.query("project") || undefined, Number(c.req.query("days")) || 90)) satisfies StatsReport),
);

// Read stats now instead of waiting for the next scheduled run. Any member may.
routes.post("/analytics/refresh", async (c) => {
  const b = await readJson(c);
  return c.json((await refreshStats(c.env, optionalString(b.projectId) ?? "", b.auto === true)) satisfies StatsSyncSummary);
});
