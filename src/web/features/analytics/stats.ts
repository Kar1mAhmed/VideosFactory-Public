// The sums behind the Analytics page, as pure functions over the report: daily gains from running
// totals, totals for the headline numbers, and the per-project / platform / channel breakdown.
import type { StatsPoint, StatsRowView } from "../../../../shared/contracts/analytics";
import { PLATFORM_LABELS, type Platform } from "../../../../shared/domain/platforms";

const DAY_MS = 86_400_000;

export type Gains = Map<string, Map<string, number>>;
export type MetricKey = "v" | "l" | "c";

const sum = (rows: StatsRowView[], pick: (r: StatsRowView) => number | null) => rows.reduce((t, r) => t + (pick(r) ?? 0), 0);

/** Likes, comments and shares per view, in %: how many viewers did something. */
export const engagement = (r: Pick<StatsRowView, "views" | "likes" | "comments" | "shares">) =>
  r.views ? (((r.likes ?? 0) + (r.comments ?? 0) + (r.shares ?? 0)) / r.views) * 100 : null;

export const platformLabel = (p: string) => PLATFORM_LABELS[p as Platform] ?? p;

const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** The last `n` days, oldest first, ending today minus `endOffset` days (UTC, like the stored readings). */
export const lastDays = (n: number, endOffset = 0, now = Date.now()) => Array.from({ length: n }, (_, i) => isoDay(now - (n - 1 - i + endOffset) * DAY_MS));

/**
 * Gains per publication per day. Readings are running totals, so a day's gain is the difference
 * from the reading before it. A video's first reading counts as gain only when it was posted within
 * two days before it (otherwise it is just where tracking started).
 */
export function gainsByPublication(series: StatsPoint[], rows: StatsRowView[], key: MetricKey): Gains {
  const posted = new Map(rows.map((r) => [r.publicationId, r.postedAt]));
  const byPub = new Map<string, StatsPoint[]>();
  for (const r of series) {
    if (!posted.has(r.p)) continue;
    const list = byPub.get(r.p) ?? [];
    list.push(r);
    byPub.set(r.p, list);
  }
  const out: Gains = new Map();
  for (const [pub, list] of byPub) {
    const gains = new Map<string, number>();
    let prev: number | null = null;
    for (const r of list) {
      const v = r[key];
      if (v == null) continue;
      if (prev == null) {
        const at = posted.get(pub);
        if (at && Date.parse(`${r.d}T23:59:59Z`) - Date.parse(at) < 2 * DAY_MS) gains.set(r.d, v);
      } else {
        gains.set(r.d, Math.max(0, v - prev));
      }
      prev = v;
    }
    out.set(pub, gains);
  }
  return out;
}

export const gainOver = (gains: Map<string, number> | undefined, days: string[]) => (gains ? days.reduce((t, d) => t + (gains.get(d) ?? 0), 0) : 0);

export const totalGain = (gains: Gains, days: string[]) => [...gains.values()].reduce((t, g) => t + gainOver(g, days), 0);

/** The sum of every publication's gain on each day. */
export const dailyTotals = (gains: Gains, days: string[]) => days.map((d) => [...gains.values()].reduce((t, g) => t + (g.get(d) ?? 0), 0));

export type GroupBy = "project" | "platform" | "channel";

export interface GroupRow {
  name: string;
  videos: number;
  views: number;
  gained: number;
  perVideo: number;
  engagement: number | null;
  watched: number | null;
}

const average = (rows: StatsRowView[], pick: (r: StatsRowView) => number | null) => {
  const known = rows.filter((r) => pick(r) != null);
  return known.length ? sum(known, pick) / known.length : null;
};

/** One line per project, platform or channel, most views first. */
export function groupRows(rows: StatsRowView[], by: GroupBy, viewGains: Gains, days: string[]): GroupRow[] {
  const keyOf = (r: StatsRowView) => (by === "project" ? r.projectName : by === "platform" ? platformLabel(r.platform) : r.accountName || "No channel");
  const map = new Map<string, StatsRowView[]>();
  for (const r of rows) map.set(keyOf(r), [...(map.get(keyOf(r)) ?? []), r]);
  return [...map.entries()]
    .map(([name, list]) => {
      const views = sum(list, (r) => r.views);
      return {
        name,
        videos: list.length,
        views,
        gained: list.reduce((t, r) => t + gainOver(viewGains.get(r.publicationId), days), 0),
        perVideo: list.length ? views / list.length : 0,
        engagement: views ? ((sum(list, (r) => r.likes) + sum(list, (r) => r.comments) + sum(list, (r) => r.shares)) / views) * 100 : null,
        watched: average(list, (r) => r.avgViewPercentage),
      };
    })
    .sort((a, b) => b.views - a.views);
}

export interface Totals {
  /** Rows that have been read at least once. */
  measured: number;
  views: number;
  likes: number;
  comments: number;
  engagement: number | null;
  avgWatched: number | null;
  hoursWatched: number;
  subscribers: number;
}

export function totals(rows: StatsRowView[]): Totals {
  const measured = rows.filter((r) => r.views != null);
  const views = sum(measured, (r) => r.views);
  const likes = sum(measured, (r) => r.likes);
  const comments = sum(measured, (r) => r.comments);
  return {
    measured: measured.length,
    views,
    likes,
    comments,
    engagement: views ? ((likes + comments + sum(measured, (r) => r.shares)) / views) * 100 : null,
    avgWatched: average(measured, (r) => r.avgViewPercentage),
    hoursWatched: Math.round(sum(measured, (r) => r.minutesWatched) / 60),
    subscribers: sum(measured, (r) => r.subscribersGained),
  };
}
