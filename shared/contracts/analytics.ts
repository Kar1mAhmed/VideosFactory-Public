// What the analytics API sends and receives: the stats report behind the Analytics page and
// the summary of a stats read. Pure types, used by the Worker's views and the dashboard's calls.

/** One posted publication with its latest reading. */
export interface StatsRowView {
  publicationId: string;
  videoId: string;
  platform: string;
  title: string;
  projectId: string;
  projectName: string;
  accountName: string;
  hasPoster: boolean;
  postedAt: string | null;
  url: string | null;
  privacy: string;
  /** When a stats read first found the video gone from the platform (deleted or made private); null while it is there. */
  missingSince: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  minutesWatched: number | null;
  avgViewDuration: number | null;
  avgViewPercentage: number | null;
  subscribersGained: number | null;
  /** The views of the last reading at least 7 days old, for "last 7 days". */
  viewsWeekAgo: number | null;
  fetchedAt: string | null;
}

/** A connected channel stats are read from (YouTube, Instagram, Facebook) and the state of its last stats read. */
export interface StatsChannelView {
  id: string;
  name: string;
  platform: string;
  projectId: string;
  projectName: string;
  syncedAt: string | null;
  error: string;
}

/** One daily reading: publication id, day, views, likes, comments (short keys: there are many). */
export interface StatsPoint {
  p: string;
  d: string;
  v: number | null;
  l: number | null;
  c: number | null;
}

/** GET /api/analytics */
export interface StatsReport {
  days: number;
  series: StatsPoint[];
  rows: StatsRowView[];
  channels: StatsChannelView[];
}

/** POST /api/analytics/refresh, and the stats cron. */
export interface StatsSyncSummary {
  channels: number;
  skipped: number;
  videos: number;
  errors: { account: string; error: string }[];
}

/** POST /api/analytics/refresh */
export interface StatsRefreshInput {
  projectId?: string;
  /** Sent when the page reads on open: skips channels read in the last 15 minutes. */
  auto?: boolean;
}
