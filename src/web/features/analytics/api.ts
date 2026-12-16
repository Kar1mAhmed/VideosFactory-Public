// The analytics feature's calls: the stats report and reading fresh numbers now.
import type { StatsRefreshInput, StatsReport, StatsSyncSummary } from "../../../../shared/contracts/analytics";
import { request } from "../../lib/http";

export const ANALYTICS_KEY = "/analytics";

/** The report path: `days` of daily readings, for one project or all. */
export const reportKey = (days: number, projectId: string) => `${ANALYTICS_KEY}?days=${days}${projectId ? `&project=${encodeURIComponent(projectId)}` : ""}`;

export const getStatsReport = (days: number, projectId: string) => request<StatsReport>("GET", reportKey(days, projectId));
export const refreshStats = (input: StatsRefreshInput) => request<StatsSyncSummary>("POST", "/analytics/refresh", input);
