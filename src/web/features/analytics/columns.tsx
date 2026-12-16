// The number columns of the Videos table: how each one reads, sorts and exports. The person picks
// which show (Columns menu, kept in this browser); the CSV export follows the same choice.
import type { ReactNode } from "react";
import type { StatsRowView } from "../../../../shared/contracts/analytics";
import { exactTime, percent, statNumber, watchTime, when } from "../../lib/format";
import { Sparkline } from "./components/Sparkline";
import { engagement } from "./stats";

/** What a row needs besides itself: its gain and daily trend in the chosen period. */
export interface RowContext {
  gained: number | null;
  trend: number[];
}

const COLUMN_IDS = [
  "views",
  "gained",
  "trend",
  "likes",
  "comments",
  "shares",
  "engagement",
  "avgWatched",
  "avgDuration",
  "watchTime",
  "subscribers",
  "posted",
] as const;
export type ColumnId = (typeof COLUMN_IDS)[number];

type Cell = string | number | null | undefined;

export interface StatColumn {
  id: ColumnId;
  label: string;
  hint?: string;
  /** Sorts by this; a column without it is not sortable. */
  value?: (r: StatsRowView, c: RowContext) => number | null;
  render: (r: StatsRowView, c: RowContext) => ReactNode;
  /** The CSV header and value; a column without it is left out of the export. */
  csv?: { header: (rangeDays: number) => string; value: (r: StatsRowView, c: RowContext) => Cell };
}

const fixed = (n: number | null, digits: number) => (n == null ? null : n.toFixed(digits));

export const COLUMNS: StatColumn[] = [
  {
    id: "views",
    label: "Views",
    value: (r) => r.views,
    render: (r) => <strong>{statNumber(r.views)}</strong>,
    csv: { header: () => "Views", value: (r) => r.views },
  },
  {
    id: "gained",
    label: "Gained",
    hint: "Views gained in the chosen period",
    value: (_, c) => c.gained,
    render: (_, c) => (c.gained == null ? "–" : c.gained > 0 ? `+${statNumber(c.gained)}` : "0"),
    csv: { header: (days) => `Gained (${days} days)`, value: (_, c) => c.gained },
  },
  { id: "trend", label: "Trend", hint: "Daily views in the chosen period", render: (_, c) => <Sparkline values={c.trend} /> },
  { id: "likes", label: "Likes", value: (r) => r.likes, render: (r) => statNumber(r.likes), csv: { header: () => "Likes", value: (r) => r.likes } },
  {
    id: "comments",
    label: "Comments",
    value: (r) => r.comments,
    render: (r) => statNumber(r.comments),
    csv: { header: () => "Comments", value: (r) => r.comments },
  },
  { id: "shares", label: "Shares", value: (r) => r.shares, render: (r) => statNumber(r.shares), csv: { header: () => "Shares", value: (r) => r.shares } },
  {
    id: "engagement",
    label: "Engagement",
    hint: "Likes, comments and shares per view",
    value: (r) => engagement(r),
    render: (r) => percent(engagement(r)),
    csv: { header: () => "Engagement %", value: (r) => fixed(engagement(r), 2) },
  },
  {
    id: "avgWatched",
    label: "Avg watched",
    hint: "Share of the video people watch (YouTube Analytics, 2–3 days behind)",
    value: (r) => r.avgViewPercentage,
    render: (r) => percent(r.avgViewPercentage),
    csv: { header: () => "Avg watched %", value: (r) => fixed(r.avgViewPercentage, 1) },
  },
  {
    id: "avgDuration",
    label: "Avg view",
    hint: "Average time watched per view",
    value: (r) => r.avgViewDuration,
    render: (r) => watchTime(r.avgViewDuration),
    csv: { header: () => "Avg view (s)", value: (r) => r.avgViewDuration },
  },
  {
    id: "watchTime",
    label: "Watch time",
    hint: "Hours watched",
    value: (r) => r.minutesWatched,
    render: (r) => (r.minutesWatched == null ? "–" : `${statNumber(Math.round(r.minutesWatched / 6) / 10)} h`),
    csv: { header: () => "Watch time (min)", value: (r) => r.minutesWatched },
  },
  {
    id: "subscribers",
    label: "Subs",
    hint: "Subscribers gained from this video",
    value: (r) => r.subscribersGained,
    render: (r) => statNumber(r.subscribersGained),
    csv: { header: () => "Subscribers", value: (r) => r.subscribersGained },
  },
  {
    id: "posted",
    label: "Posted",
    value: (r) => (r.postedAt ? Date.parse(r.postedAt) : null),
    render: (r) => (r.postedAt ? <span title={exactTime(r.postedAt)}>{when(r.postedAt)}</span> : "–"),
  },
];

export const DEFAULT_COLUMNS: ColumnId[] = ["views", "gained", "trend", "likes", "comments", "engagement", "avgWatched"];

/** Rows in the table's order: by the sorted column's value (Views when it is not sortable), nulls last. */
export function sortStats(rows: StatsRowView[], sort: { id: string; dir: "asc" | "desc" }, contextOf: (r: StatsRowView) => RowContext): StatsRowView[] {
  const col = COLUMNS.find((c) => c.id === sort.id && c.value) ?? COLUMNS[0];
  const value = (r: StatsRowView) => col.value?.(r, contextOf(r)) ?? null;
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x == null || y == null) return x == null && y == null ? 0 : x == null ? 1 : -1;
    return sort.dir === "asc" ? x - y : y - x;
  });
}

export const isColumnId = (v: unknown): v is ColumnId => typeof v === "string" && (COLUMN_IDS as readonly string[]).includes(v);
