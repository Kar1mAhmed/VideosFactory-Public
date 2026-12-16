// Stage 4: read how posted videos perform and store a daily snapshot per publication, and the
// reports built from those snapshots.
//
// What is read per platform is in collect.service.ts. If part of a read fails (YouTube's
// Analytics API, say), what did come back is still stored and the reason is kept on the account
// (stats_error). Docs: docs/platforms/youtube.md section 8, docs/platforms/analytics-data.md.
import type { StatsPoint, StatsSyncSummary } from "../../../../shared/contracts/analytics";
import type { Env } from "../../platform/env";
import { now } from "../../platform/time";
import { getProjectRow } from "../projects";
import { listConnectedAccountsOn, setStatsSynced } from "../publishing";
import {
  listPerformanceRows,
  listStatsChannels,
  listStatsReportRows,
  listStatsSeries,
  type PerformanceRow,
  type StatsChannelRow,
  type StatsReportRow,
} from "./analytics.repo";
import { readAccount } from "./collect.service";
import { COLLECTED_PLATFORMS } from "./video-stats.rules";

export type { PerformanceRow } from "./analytics.repo";

/** The Analytics page's data: the span in days, the daily readings, the posted publications and the channels. */
export interface StatsReportData {
  days: number;
  series: StatsPoint[];
  rows: StatsReportRow[];
  channels: StatsChannelRow[];
}

// Read stats for every connected YouTube channel, Instagram account and Facebook Page (or one
// project's); collect.service.ts reads each. Never throws:
// a failing channel is recorded on the account and the others still run.
// minAgeMs skips channels read more recently than that (the Analytics page reads on open,
// and two people opening it should not spend quota twice).
export async function syncStats(env: Env, projectId?: string, minAgeMs = 0): Promise<StatsSyncSummary> {
  const accounts = await listConnectedAccountsOn(env, COLLECTED_PLATFORMS, projectId);
  const summary: StatsSyncSummary = { channels: 0, skipped: 0, videos: 0, errors: [] };
  for (const row of accounts) {
    if (minAgeMs && row.stats_synced_at && Date.now() - Date.parse(row.stats_synced_at) < minAgeMs) {
      summary.skipped += 1;
      continue;
    }
    summary.channels += 1;
    try {
      const r = await readAccount(env, row);
      await setStatsSynced(env, row.id, { at: now(), error: r.error.slice(0, 500) });
      summary.videos += r.videos;
      if (r.error) summary.errors.push({ account: row.display_name, error: r.error });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await setStatsSynced(env, row.id, { at: now(), error: message.slice(0, 500) });
      summary.errors.push({ account: row.display_name, error: message });
    }
  }
  return summary;
}

/** POST /api/analytics/refresh: read stats now instead of waiting for the next scheduled run.
 *  On open the page sends auto, which skips channels read in the last 15 minutes; "Refresh now"
 *  skips only channels read in the last minute. */
export async function refreshStats(env: Env, projectRef: string, auto: boolean): Promise<StatsSyncSummary> {
  const projectId = projectRef ? (await getProjectRow(env, projectRef)).id : undefined;
  return syncStats(env, projectId, auto ? 15 * 60_000 : 60_000);
}

// The Analytics page: every posted publication with its latest reading and its views a
// week earlier (for "last 7 days"), each channel's sync state, and the daily readings of
// the last `days` days (one row per publication per day) for the charts and trends.
export async function statsReport(env: Env, projectId?: string, days = 90): Promise<StatsReportData> {
  const rows = await listStatsReportRows(env.DB, projectId);
  const channels = await listStatsChannels(env.DB, COLLECTED_PLATFORMS, projectId);
  const span = Math.max(7, Math.min(365, Math.round(days)));
  const series = await listStatsSeries(env.DB, span, projectId);
  return { days: span, series, rows, channels };
}

/** A project's posted videos with their latest reading, most viewed first (what Claude learns from). */
export const listPerformance = (env: Env, projectId: string): Promise<PerformanceRow[]> => listPerformanceRows(env.DB, projectId);
