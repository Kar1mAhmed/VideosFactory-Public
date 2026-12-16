// Every choice on the Analytics page lives in the URL, so a view survives a reload and can be shared:
// the filters, the chart's metric and period, the breakdown, the table's sort. Defaults are left out.
// Several keys change in one step (a new project also clears the channel): one useUrlFields.
import { useCallback, useMemo } from "react";
import { useSessionUrlFlag, useUrlFields } from "../../../lib/hooks";
import type { SortState } from "../../../ui";
import { isColumnId } from "../columns";
import type { GroupBy } from "../stats";

export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export const METRICS = [
  { id: "views", label: "Views", key: "v" },
  { id: "likes", label: "Likes", key: "l" },
  { id: "comments", label: "Comments", key: "c" },
] as const;
export type Metric = (typeof METRICS)[number]["id"];

export const GROUPS: { id: GroupBy; label: string; plural: string }[] = [
  { id: "project", label: "Project", plural: "projects" },
  { id: "platform", label: "Platform", plural: "platforms" },
  { id: "channel", label: "Channel", plural: "channels" },
];

export const POSTED_WITHIN = [
  { value: "", label: "Any time" },
  { value: "7", label: "Last 7 days" },
  { value: "30", label: "Last 30 days" },
  { value: "90", label: "Last 90 days" },
];

export interface AnalyticsFilters {
  /** "1": only the projects the signed-in person owns ("Mine only"). */
  mine: string;
  project: string;
  platform: string;
  channel: string;
  /** Days, or "" for any time. */
  posted: string;
  q: string;
  range: Range;
  metric: Metric;
  by: GroupBy;
  sort: SortState;
}

/** What `set` takes: URL values, "" to go back to the default. */
export type FiltersPatch = Partial<Record<"mine" | "project" | "platform" | "channel" | "posted" | "q" | "range" | "metric" | "by" | "sort" | "dir", string>>;

const URL_DEFAULTS = {
  mine: "",
  project: "",
  platform: "",
  channel: "",
  posted: "",
  q: "",
  range: "30",
  metric: "views",
  by: "project",
  sort: "views",
  dir: "desc",
};

export function useAnalyticsFilters() {
  const [url, set] = useUrlFields(URL_DEFAULTS);
  const filters = useMemo<AnalyticsFilters>(() => {
    const range = Number(url.range);
    return {
      mine: url.mine === "1" ? "1" : "",
      project: url.project,
      platform: url.platform,
      channel: url.channel,
      posted: url.posted,
      q: url.q,
      range: (RANGES as readonly number[]).includes(range) ? (range as Range) : 30,
      metric: METRICS.find((m) => m.id === url.metric)?.id ?? "views",
      by: GROUPS.find((g) => g.id === url.by)?.id ?? "project",
      sort: { id: isColumnId(url.sort) ? url.sort : "views", dir: url.dir === "asc" ? "asc" : "desc" },
    };
  }, [url]);

  // Once turned on, "Mine only" stays on every time the page opens until the tab is closed.
  const setMine = useCallback((on: boolean) => set({ mine: on ? "1" : "" }), [set]);
  useSessionUrlFlag("analytics-mine", filters.mine === "1", setMine);

  const filtered = Boolean(filters.mine || filters.project || filters.platform || filters.channel || filters.posted || filters.q);
  const clear = useCallback(() => set({ mine: "", project: "", platform: "", channel: "", posted: "", q: "" }), [set]);

  return { filters, set, filtered, clear };
}
