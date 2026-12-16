// Feeding performance back to Claude (stage 4): the brief's "How published videos performed"
// section and the get_performance table, as Markdown, from the latest readings.
import type { Env } from "../../platform/env";
import { listPerformance, type PerformanceRow } from "./analytics.service";

// Too new to judge: views keep growing fast for the first days.
const SETTLE_MS = 3 * 86400 * 1000;

export const engagementOf = (r: PerformanceRow): number | null => (r.views ? (((r.likes ?? 0) + (r.comments ?? 0) + (r.shares ?? 0)) / r.views) * 100 : null);

export const fmt = (n: number | null | undefined, digits = 0): string => (n == null ? "–" : n.toLocaleString("en-US", { maximumFractionDigits: digits }));

// The opening of the script: what the viewer hears in the first seconds.
export const hookOf = (script: string): string => {
  const first =
    script
      .replace(/\s+/g, " ")
      .trim()
      .split(/(?<=[.!?؟])\s/)[0] ?? "";
  return first.length > 160 ? `${first.slice(0, 157)}…` : first;
};

export const median = (list: number[]): number | null => {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export function perfLine(r: PerformanceRow): string {
  const bits = [
    `${fmt(r.views)} views`,
    r.avg_view_percentage != null ? `${fmt(r.avg_view_percentage, 1)}% watched` : "",
    r.avg_view_duration != null ? `${fmt(r.avg_view_duration, 1)} s average view` : "",
    engagementOf(r) != null ? `${fmt(engagementOf(r), 2)}% engagement` : "",
    r.duration_ms ? `${Math.round(r.duration_ms / 1000)} s long` : "",
    r.posted_at ? `posted ${r.posted_at.slice(0, 10)}` : "",
  ]
    .filter(Boolean)
    .join(", ");
  const ids = [`video \`${r.video_id}\``, r.source_id ? `source \`${r.source_id}\`` : ""].filter(Boolean).join(", ");
  const hook = hookOf(r.script);
  return `- **${r.title}** (${r.platform}${r.account_name ? ` · ${r.account_name}` : ""}): ${bits}. ${ids}.${hook ? `\n  Opening: "${hook}"` : ""}`;
}

const HOW_TO_USE =
  'Use these numbers to choose topics, hooks, length and pacing for the next videos: do more of what the strongest videos share and less of what the weakest share. Do not copy a video. "% watched" (average share of the video people watch) and the opening line matter most for Shorts. When a pattern holds across several videos, propose it to the person as one line for the project instructions\' `## What works` section, and write it there with `edit_project_instructions` only after they agree. Numbers come from the platforms every 6 hours; watch time lags 2-3 days.';

// The brief's short version: medians, the best five and the weakest three.
export async function performanceSection(env: Env, projectId: string): Promise<string> {
  const all = await listPerformance(env, projectId);
  const settled = all.filter((r) => r.posted_at && Date.now() - Date.parse(r.posted_at) > SETTLE_MS);
  if (!settled.length) {
    return `## How published videos performed\n\n${all.length ? `${all.length} posted video${all.length > 1 ? "s are" : " is"} less than 3 days old: too early to judge.` : "No posted video has statistics yet."} When there are some, this section lists the strongest and weakest.`;
  }
  const byViews = [...settled].sort((a, b) => (b.views ?? 0) - (a.views ?? 0));
  const best = byViews.slice(0, 5);
  const weakest = byViews.length > 8 ? byViews.slice(-3).reverse() : [];
  const medViews = median(settled.map((r) => r.views ?? 0));
  const medWatched = median(settled.flatMap((r) => (r.avg_view_percentage != null ? [r.avg_view_percentage] : [])));
  return [
    "## How published videos performed",
    `${settled.length} posted video${settled.length > 1 ? "s" : ""} older than 3 days. Median: ${fmt(medViews)} views${medWatched != null ? `, ${fmt(medWatched, 1)}% watched` : ""}. Full table: \`get_performance\`.`,
    HOW_TO_USE,
    "### Strongest\n\n" + best.map(perfLine).join("\n"),
    weakest.length ? "### Weakest\n\n" + weakest.map(perfLine).join("\n") : "",
  ]
    .filter(Boolean)
    .join("\n\n");
}

// The full table for the get_performance tool.
export async function performanceReport(env: Env, projectId: string, projectName: string, limit = 50): Promise<string> {
  const rows = await listPerformance(env, projectId);
  if (!rows.length) return `# Performance: ${projectName}\n\nNo posted video has statistics yet.`;
  const young = rows.filter((r) => !r.posted_at || Date.now() - Date.parse(r.posted_at) <= SETTLE_MS).length;
  return [
    `# Performance: ${projectName}`,
    `${rows.length} posted video${rows.length > 1 ? "s" : ""} with statistics, most viewed first${young ? ` (${young} less than 3 days old, still growing)` : ""}. Open a video's code with \`get_video_source\` and its source id.`,
    HOW_TO_USE,
    rows.slice(0, limit).map(perfLine).join("\n"),
  ].join("\n\n");
}
