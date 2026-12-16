// SQL for analytics: the daily stats snapshot per publication (publication_stats), the stats
// read state on each YouTube account, and the reports read from them.
import type { StatsPoint } from "../../../../shared/contracts/analytics";
import { all } from "../../platform/db";

/** One day's reading of one publication. Null analytics numbers keep the ones stored that day. */
export interface DailyStats {
  publicationId: string;
  day: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  minutesWatched: number | null;
  avgViewDuration: number | null;
  avgViewPercentage: number | null;
  subscribersGained: number | null;
  /** Instagram only (migration 0045); null elsewhere. */
  saves?: number | null;
  reach?: number | null;
  /** The retention curve as JSON (video-stats.rules.ts retentionPoints), on the days it is read. */
  retention?: string | null;
  fetchedAt: string;
}

/** A posted publication on the Analytics page, with its latest reading (a row of the report). */
export interface StatsReportRow {
  id: string;
  video_id: string;
  platform: string;
  posted_at: string | null;
  platform_url: string | null;
  privacy: string;
  missing_since: string | null;
  title: string;
  project_id: string;
  project_name: string;
  has_poster: number;
  account_name: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  minutes_watched: number | null;
  avg_view_duration: number | null;
  avg_view_percentage: number | null;
  subscribers_gained: number | null;
  fetched_at: string | null;
  views_week_ago: number | null;
}

export interface StatsChannelRow {
  id: string;
  display_name: string;
  platform: string;
  project_id: string;
  project_name: string;
  stats_synced_at: string | null;
  stats_error: string | null;
}

/** A posted video with its latest reading, for what Claude learns from. */
export interface PerformanceRow {
  video_id: string;
  title: string;
  script: string;
  duration_ms: number | null;
  source_id: string | null;
  platform: string;
  account_name: string | null;
  posted_at: string | null;
  url: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  avg_view_duration: number | null;
  avg_view_percentage: number | null;
}

/** Stores readings, 50 statements per batch. */
export async function upsertDailyStats(db: D1Database, readings: DailyStats[]): Promise<void> {
  const statements = readings.map((r) =>
    db
      .prepare(
        `INSERT INTO publication_stats (publication_id, day, views, likes, comments, shares, minutes_watched, avg_view_duration, avg_view_percentage, subscribers_gained, saves, reach, retention, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (publication_id, day) DO UPDATE SET
           views = excluded.views, likes = excluded.likes, comments = excluded.comments,
           -- keep earlier analytics numbers when this read has none (analytics lags or failed)
           shares = COALESCE(excluded.shares, shares), minutes_watched = COALESCE(excluded.minutes_watched, minutes_watched),
           avg_view_duration = COALESCE(excluded.avg_view_duration, avg_view_duration),
           avg_view_percentage = COALESCE(excluded.avg_view_percentage, avg_view_percentage),
           subscribers_gained = COALESCE(excluded.subscribers_gained, subscribers_gained),
           saves = COALESCE(excluded.saves, saves), reach = COALESCE(excluded.reach, reach),
           retention = COALESCE(excluded.retention, retention),
           fetched_at = excluded.fetched_at`,
      )
      .bind(
        r.publicationId,
        r.day,
        r.views,
        r.likes,
        r.comments,
        r.shares,
        r.minutesWatched,
        r.avgViewDuration,
        r.avgViewPercentage,
        r.subscribersGained,
        r.saves ?? null,
        r.reach ?? null,
        r.retention ?? null,
        r.fetchedAt,
      ),
  );
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50));
}

/** Every posted publication (all or one project's), with its latest reading and its views a
 *  week earlier, most viewed first, at most 1000. */
export const listStatsReportRows = (db: D1Database, projectId?: string) =>
  all<StatsReportRow>(
    db,
    `SELECT p.id, p.video_id, p.platform, p.posted_at, p.platform_url, p.privacy, p.missing_since,
            v.title, v.project_id, pr.name AS project_name, (v.poster_key IS NOT NULL) AS has_poster,
            a.display_name AS account_name,
            s.views, s.likes, s.comments, s.shares, s.minutes_watched, s.avg_view_duration, s.avg_view_percentage, s.subscribers_gained, s.fetched_at,
            (SELECT w.views FROM publication_stats w WHERE w.publication_id = p.id AND w.day <= date('now', '-7 day') ORDER BY w.day DESC LIMIT 1) AS views_week_ago
       FROM publications p
       JOIN videos v ON v.id = p.video_id
       JOIN projects pr ON pr.id = v.project_id
       LEFT JOIN social_accounts a ON a.id = p.account_id
       LEFT JOIN publication_stats s ON s.publication_id = p.id AND s.day = (SELECT MAX(x.day) FROM publication_stats x WHERE x.publication_id = p.id)
      WHERE p.status = 'posted'${projectId ? " AND v.project_id = ?" : ""}
      ORDER BY COALESCE(s.views, -1) DESC, p.posted_at DESC
      LIMIT 1000`,
    ...(projectId ? [projectId] : []),
  );

/** Connected channels on the platforms stats are read from (all or one project's), with their stats read state. */
export const listStatsChannels = (db: D1Database, platforms: readonly string[], projectId?: string) =>
  all<StatsChannelRow>(
    db,
    `SELECT a.id, a.display_name, a.platform, a.project_id, pr.name AS project_name, a.stats_synced_at, a.stats_error
       FROM social_accounts a JOIN projects pr ON pr.id = a.project_id
      WHERE a.status = 'connected' AND a.platform IN (${platforms.map(() => "?").join(", ")})${projectId ? " AND a.project_id = ?" : ""}
      ORDER BY pr.name, a.platform, a.display_name`,
    ...platforms,
    ...(projectId ? [projectId] : []),
  );

/** The daily readings of the last `days` days, one row per publication per day, at most 50,000. */
export const listStatsSeries = (db: D1Database, days: number, projectId?: string) =>
  all<StatsPoint>(
    db,
    `SELECT s.publication_id AS p, s.day AS d, s.views AS v, s.likes AS l, s.comments AS c
       FROM publication_stats s
       JOIN publications p ON p.id = s.publication_id
       JOIN videos v ON v.id = p.video_id
      WHERE p.status = 'posted' AND s.day >= date('now', ?)${projectId ? " AND v.project_id = ?" : ""}
      ORDER BY s.day
      LIMIT 50000`,
    `-${days} day`,
    ...(projectId ? [projectId] : []),
  );

/** A project's posted videos that have views, with their latest reading, most viewed first. */
export const listPerformanceRows = (db: D1Database, projectId: string) =>
  all<PerformanceRow>(
    db,
    `SELECT v.id AS video_id, v.title, v.script, v.duration_ms, v.source_id, p.platform, a.display_name AS account_name, p.posted_at, p.platform_url AS url,
            s.views, s.likes, s.comments, s.shares, s.avg_view_duration, s.avg_view_percentage
       FROM publications p
       JOIN videos v ON v.id = p.video_id
       LEFT JOIN social_accounts a ON a.id = p.account_id
       JOIN publication_stats s ON s.publication_id = p.id AND s.day = (SELECT MAX(x.day) FROM publication_stats x WHERE x.publication_id = p.id)
      WHERE p.status = 'posted' AND v.project_id = ? AND s.views IS NOT NULL
      ORDER BY s.views DESC
      LIMIT 500`,
    projectId,
  );
