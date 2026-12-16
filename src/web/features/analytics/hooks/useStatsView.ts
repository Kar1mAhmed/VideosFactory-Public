// Everything the Analytics page shows, worked out from the report and the filters: the matching
// rows, daily gains for the chart, each row's gain and trend, the totals, and the breakdown.
import { useCallback, useMemo } from "react";
import type { StatsReport, StatsRowView } from "../../../../../shared/contracts/analytics";
import { matchesQuery } from "../../../lib/format";
import type { RowContext } from "../columns";
import { dailyTotals, gainOver, gainsByPublication, groupRows, lastDays, totalGain, totals } from "../stats";
import { METRICS, type AnalyticsFilters } from "./useAnalyticsFilters";

const DAY_MS = 86_400_000;

/** `myProjects` holds the ids of the person's own projects while "Mine only" is on, else null. */
export function useStatsView(report: StatsReport | undefined, f: AnalyticsFilters, myProjects: ReadonlySet<string> | null) {
  const allRows = useMemo(() => (report?.rows ?? []).filter((r) => !myProjects || myProjects.has(r.projectId)), [report, myProjects]);
  const series = useMemo(() => report?.series ?? [], [report]);

  const platforms = useMemo(() => [...new Set(allRows.map((r) => r.platform))], [allRows]);
  const channels = useMemo(
    () =>
      [
        ...new Set(
          allRows
            .filter((r) => !f.platform || r.platform === f.platform)
            .map((r) => r.accountName)
            .filter(Boolean),
        ),
      ].sort(),
    [allRows, f.platform],
  );

  const rows = useMemo(() => {
    const since = f.posted ? Date.now() - Number(f.posted) * DAY_MS : 0;
    return allRows.filter(
      (r) =>
        (!f.platform || r.platform === f.platform) &&
        (!f.channel || r.accountName === f.channel) &&
        (!since || (r.postedAt && Date.parse(r.postedAt) >= since)) &&
        matchesQuery(`${r.title} ${r.projectName}`, f.q),
    );
  }, [allRows, f.platform, f.channel, f.posted, f.q]);

  const days = useMemo(() => lastDays(f.range), [f.range]);
  const prevDays = useMemo(() => lastDays(f.range, f.range), [f.range]);
  const metricKey = METRICS.find((m) => m.id === f.metric)?.key ?? "v";
  const viewGains = useMemo(() => gainsByPublication(series, rows, "v"), [series, rows]);
  const metricGains = useMemo(() => (metricKey === "v" ? viewGains : gainsByPublication(series, rows, metricKey)), [metricKey, viewGains, series, rows]);
  const hasSeries = series.length > 0;

  const daily = useMemo(() => dailyTotals(metricGains, days), [metricGains, days]);
  const contextOf = useCallback(
    (r: StatsRowView): RowContext => {
      const g = viewGains.get(r.publicationId);
      return { gained: hasSeries ? gainOver(g, days) : null, trend: days.map((d) => g?.get(d) ?? 0) };
    },
    [viewGains, days, hasSeries],
  );

  const sums = useMemo(() => totals(rows), [rows]);
  const gainedNow = useMemo(() => totalGain(viewGains, days), [viewGains, days]);
  const gainedBefore = useMemo(() => totalGain(viewGains, prevDays), [viewGains, prevDays]);
  const groups = useMemo(() => groupRows(rows, f.by, viewGains, days), [rows, f.by, viewGains, days]);

  const syncChannels = (report?.channels ?? []).filter((c) => (!myProjects || myProjects.has(c.projectId)) && (!f.channel || c.name === f.channel));
  const lastSync =
    syncChannels
      .map((c) => c.syncedAt)
      .filter((s): s is string => Boolean(s))
      .sort()
      .pop() ?? null;
  const problems = syncChannels.filter((c) => c.error);

  return { allRows, rows, platforms, channels, days, daily, hasSeries, contextOf, sums, gainedNow, gainedBefore, groups, lastSync, problems };
}
