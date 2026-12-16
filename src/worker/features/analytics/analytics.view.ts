// The Analytics page's rows and channels, as sent to the dashboard.
import type { StatsChannelView, StatsPoint, StatsReport, StatsRowView } from "../../../../shared/contracts/analytics";
import type { StatsChannelRow, StatsReportRow } from "./analytics.repo";

const statsRowView = (r: StatsReportRow): StatsRowView => ({
  publicationId: r.id,
  videoId: r.video_id,
  platform: r.platform,
  title: r.title,
  projectId: r.project_id,
  projectName: r.project_name,
  accountName: r.account_name ?? "",
  hasPoster: Boolean(r.has_poster),
  postedAt: r.posted_at,
  url: r.platform_url,
  privacy: r.privacy,
  missingSince: r.missing_since,
  views: r.views,
  likes: r.likes,
  comments: r.comments,
  shares: r.shares,
  minutesWatched: r.minutes_watched,
  avgViewDuration: r.avg_view_duration,
  avgViewPercentage: r.avg_view_percentage,
  subscribersGained: r.subscribers_gained,
  viewsWeekAgo: r.views_week_ago,
  fetchedAt: r.fetched_at,
});

const statsChannelView = (a: StatsChannelRow): StatsChannelView => ({
  id: a.id,
  name: a.display_name,
  platform: a.platform,
  projectId: a.project_id,
  projectName: a.project_name,
  syncedAt: a.stats_synced_at,
  error: a.stats_error ?? "",
});

/** GET /api/analytics */
export const statsReportView = (d: { days: number; series: StatsPoint[]; rows: StatsReportRow[]; channels: StatsChannelRow[] }): StatsReport => ({
  days: d.days,
  series: d.series,
  rows: d.rows.map(statsRowView),
  channels: d.channels.map(statsChannelView),
});
