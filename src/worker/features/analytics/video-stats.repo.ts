// SQL for the detailed video stats (MCP analytics): per-publication readings and their history
// (publication_stats), channel figures (channel_stats), and public comments
// (publication_comments, publication_comment_reads). Migration 0045.
import { all, first, run } from "../../platform/db";

/** A posted publication with its latest reading and latest retention curve. */
export interface PublicationStatsRow {
  publication_id: string;
  video_id: string;
  title: string;
  project_id: string;
  project_name: string;
  platform: string;
  account_id: string | null;
  account_name: string | null;
  posted_at: string | null;
  url: string | null;
  missing_since: string | null;
  day: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  subscribers_gained: number | null;
  minutes_watched: number | null;
  avg_view_duration: number | null;
  avg_view_percentage: number | null;
  fetched_at: string | null;
  retention: string | null;
}

/** One day's reading of one publication. */
export interface StatsHistoryRow {
  publication_id: string;
  day: string;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  reach: number | null;
  subscribers_gained: number | null;
  minutes_watched: number | null;
  avg_view_duration: number | null;
  avg_view_percentage: number | null;
}

export interface CommentRow {
  publication_id: string;
  comment_id: string;
  author: string;
  body: string;
  likes: number | null;
  replies: number | null;
  published_at: string | null;
  platform: string;
  account_name: string | null;
}

export interface CommentReadRow {
  publication_id: string;
  comment_count: number | null;
  read_at: string;
  error: string;
}

/** A channel (social account) with its latest figures. */
export interface ChannelStatsRow {
  account_id: string;
  platform: string;
  display_name: string;
  project_id: string;
  project_name: string;
  status: string;
  stats_synced_at: string | null;
  stats_error: string | null;
  day: string | null;
  followers: number | null;
  views: number | null;
  videos: number | null;
}

export interface ChannelHistoryRow {
  account_id: string;
  day: string;
  followers: number | null;
  views: number | null;
  videos: number | null;
}

export interface NewComment {
  publicationId: string;
  commentId: string;
  author: string;
  body: string;
  likes: number | null;
  replies: number | null;
  publishedAt: string | null;
  updatedAt: string | null;
  fetchedAt: string;
}

export interface PublicationStatsFilter {
  publicationId?: string;
  videoId?: string;
  projectId?: string;
  accountId?: string;
  platform?: string;
  /** Posted on or after this day (YYYY-MM-DD). */
  from?: string;
  /** Posted on or before this day (YYYY-MM-DD). */
  to?: string;
}

export const STATS_SORTS = ["views", "likes", "comments", "shares", "posted"] as const;
export type StatsSort = (typeof STATS_SORTS)[number];

const ORDER: Record<StatsSort, string> = {
  views: "COALESCE(s.views, -1) DESC",
  likes: "COALESCE(s.likes, -1) DESC",
  comments: "COALESCE(s.comments, -1) DESC",
  shares: "COALESCE(s.shares, -1) DESC",
  posted: "p.posted_at DESC",
};

// D1 takes at most 100 bound values per statement.
const chunks = <T>(list: T[], size = 90) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const marks = (n: number) => Array.from({ length: n }, () => "?").join(", ");

/** Posted publications matching the filter, with their latest reading, sorted, at most `limit`. */
export function listPublicationStatsRows(db: D1Database, f: PublicationStatsFilter, sort: StatsSort, limit: number) {
  const where: string[] = ["p.status = 'posted'"];
  const binds: unknown[] = [];
  const add = (sql: string, value: unknown) => {
    where.push(sql);
    binds.push(value);
  };
  if (f.publicationId) add("p.id = ?", f.publicationId);
  if (f.videoId) add("p.video_id = ?", f.videoId);
  if (f.projectId) add("v.project_id = ?", f.projectId);
  if (f.accountId) add("p.account_id = ?", f.accountId);
  if (f.platform) add("p.platform = ?", f.platform);
  if (f.from) add("p.posted_at >= ?", f.from);
  if (f.to) add("p.posted_at < date(?, '+1 day')", f.to);
  return all<PublicationStatsRow>(
    db,
    `SELECT p.id AS publication_id, p.video_id, v.title, v.project_id, pr.name AS project_name, p.platform, p.account_id, a.display_name AS account_name,
            p.posted_at, p.platform_url AS url, p.missing_since,
            s.day, s.views, s.likes, s.comments, s.shares, s.saves, s.reach, s.subscribers_gained, s.minutes_watched, s.avg_view_duration, s.avg_view_percentage, s.fetched_at,
            (SELECT r.retention FROM publication_stats r WHERE r.publication_id = p.id AND r.retention IS NOT NULL ORDER BY r.day DESC LIMIT 1) AS retention
       FROM publications p
       JOIN videos v ON v.id = p.video_id
       JOIN projects pr ON pr.id = v.project_id
       LEFT JOIN social_accounts a ON a.id = p.account_id
       LEFT JOIN publication_stats s ON s.publication_id = p.id AND s.day = (SELECT MAX(x.day) FROM publication_stats x WHERE x.publication_id = p.id)
      WHERE ${where.join(" AND ")}
      ORDER BY ${ORDER[sort]}, p.id
      LIMIT ?`,
    ...binds,
    limit,
  );
}

/** A video's title and project, for a video with no posted publication yet. */
export const findVideoTitleRow = (db: D1Database, videoId: string) =>
  first<{ id: string; title: string; project_id: string; project_name: string }>(
    db,
    "SELECT v.id, v.title, v.project_id, pr.name AS project_name FROM videos v JOIN projects pr ON pr.id = v.project_id WHERE v.id = ?",
    videoId,
  );

/** The video a publication belongs to. */
export const findPublicationVideoId = async (db: D1Database, publicationId: string) =>
  (await first<{ video_id: string }>(db, "SELECT video_id FROM publications WHERE id = ?", publicationId))?.video_id ?? null;

/** The daily readings of these publications since `sinceDay`, oldest first. */
export async function listStatsHistoryRows(db: D1Database, publicationIds: string[], sinceDay: string): Promise<StatsHistoryRow[]> {
  const out: StatsHistoryRow[] = [];
  for (const ids of chunks(publicationIds)) {
    out.push(
      ...(await all<StatsHistoryRow>(
        db,
        `SELECT publication_id, day, views, likes, comments, shares, saves, reach, subscribers_gained, minutes_watched, avg_view_duration, avg_view_percentage
           FROM publication_stats WHERE publication_id IN (${marks(ids.length)}) AND day >= ? ORDER BY day`,
        ...ids,
        sinceDay,
      )),
    );
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}

/** The stored comments of these publications, newest first, at most `limit`. */
export async function listCommentRows(db: D1Database, publicationIds: string[], limit: number): Promise<CommentRow[]> {
  const out: CommentRow[] = [];
  for (const ids of chunks(publicationIds)) {
    out.push(
      ...(await all<CommentRow>(
        db,
        `SELECT c.publication_id, c.comment_id, c.author, c.body, c.likes, c.replies, c.published_at, p.platform, a.display_name AS account_name
           FROM publication_comments c
           JOIN publications p ON p.id = c.publication_id
           LEFT JOIN social_accounts a ON a.id = p.account_id
          WHERE c.publication_id IN (${marks(ids.length)})
          ORDER BY c.published_at DESC
          LIMIT ?`,
        ...ids,
        limit,
      )),
    );
  }
  return out.sort((a, b) => (b.published_at ?? "").localeCompare(a.published_at ?? "")).slice(0, limit);
}

export async function listCommentReadRows(db: D1Database, publicationIds: string[]): Promise<CommentReadRow[]> {
  const out: CommentReadRow[] = [];
  for (const ids of chunks(publicationIds)) {
    out.push(...(await all<CommentReadRow>(db, `SELECT * FROM publication_comment_reads WHERE publication_id IN (${marks(ids.length)})`, ...ids)));
  }
  return out;
}

/** Stores comments (a comment read again is updated), 50 statements per batch. */
export async function upsertCommentRows(db: D1Database, comments: NewComment[]): Promise<void> {
  const statements = comments.map((c) =>
    db
      .prepare(
        `INSERT INTO publication_comments (publication_id, comment_id, author, body, likes, replies, published_at, updated_at, fetched_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (publication_id, comment_id) DO UPDATE SET
           author = excluded.author, body = excluded.body, likes = excluded.likes, replies = excluded.replies,
           updated_at = excluded.updated_at, fetched_at = excluded.fetched_at`,
      )
      .bind(c.publicationId, c.commentId, c.author, c.body, c.likes, c.replies, c.publishedAt, c.updatedAt, c.fetchedAt),
  );
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50));
}

export const upsertCommentReadRow = (db: D1Database, r: { publicationId: string; count: number | null; at: string; error: string }) =>
  run(
    db,
    `INSERT INTO publication_comment_reads (publication_id, comment_count, read_at, error) VALUES (?, ?, ?, ?)
     ON CONFLICT (publication_id) DO UPDATE SET comment_count = excluded.comment_count, read_at = excluded.read_at, error = excluded.error`,
    r.publicationId,
    r.count,
    r.at,
    r.error,
  );

/** When each publication was last read (its latest reading's fetched_at). */
export async function listLastFetchedRows(db: D1Database, publicationIds: string[]): Promise<{ publication_id: string; fetched_at: string }[]> {
  const out: { publication_id: string; fetched_at: string }[] = [];
  for (const ids of chunks(publicationIds)) {
    out.push(
      ...(await all<{ publication_id: string; fetched_at: string }>(
        db,
        `SELECT publication_id, MAX(fetched_at) AS fetched_at FROM publication_stats WHERE publication_id IN (${marks(ids.length)}) GROUP BY publication_id`,
        ...ids,
      )),
    );
  }
  return out;
}

/** The last day each publication's retention curve was read. */
export async function listRetentionDayRows(db: D1Database, publicationIds: string[]): Promise<{ publication_id: string; day: string }[]> {
  const out: { publication_id: string; day: string }[] = [];
  for (const ids of chunks(publicationIds)) {
    out.push(
      ...(await all<{ publication_id: string; day: string }>(
        db,
        `SELECT publication_id, MAX(day) AS day FROM publication_stats WHERE publication_id IN (${marks(ids.length)}) AND retention IS NOT NULL GROUP BY publication_id`,
        ...ids,
      )),
    );
  }
  return out;
}

/** Stores a channel's figures for the day (the day's last reading wins; a null keeps the earlier one). */
export const upsertChannelStatsRow = (
  db: D1Database,
  r: { accountId: string; day: string; followers: number | null; views: number | null; videos: number | null; fetchedAt: string },
) =>
  run(
    db,
    `INSERT INTO channel_stats (account_id, day, followers, views, videos, fetched_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (account_id, day) DO UPDATE SET
       followers = COALESCE(excluded.followers, followers), views = COALESCE(excluded.views, views),
       videos = COALESCE(excluded.videos, videos), fetched_at = excluded.fetched_at`,
    r.accountId,
    r.day,
    r.followers,
    r.views,
    r.videos,
    r.fetchedAt,
  );

/** Channels (not revoked), all, one project's or one, with their latest figures. */
export function listChannelStatsRows(db: D1Database, f: { projectId?: string; accountId?: string }) {
  const where = ["a.status != 'revoked'"];
  const binds: unknown[] = [];
  if (f.projectId) {
    where.push("a.project_id = ?");
    binds.push(f.projectId);
  }
  if (f.accountId) {
    where.push("a.id = ?");
    binds.push(f.accountId);
  }
  return all<ChannelStatsRow>(
    db,
    `SELECT a.id AS account_id, a.platform, a.display_name, a.project_id, pr.name AS project_name, a.status, a.stats_synced_at, a.stats_error,
            s.day, s.followers, s.views, s.videos
       FROM social_accounts a
       JOIN projects pr ON pr.id = a.project_id
       LEFT JOIN channel_stats s ON s.account_id = a.id AND s.day = (SELECT MAX(x.day) FROM channel_stats x WHERE x.account_id = a.id)
      WHERE ${where.join(" AND ")}
      ORDER BY pr.name, a.platform, a.display_name
      LIMIT 200`,
    ...binds,
  );
}

/** The daily channel figures of these accounts since `sinceDay`, oldest first. */
export async function listChannelHistoryRows(db: D1Database, accountIds: string[], sinceDay: string): Promise<ChannelHistoryRow[]> {
  const out: ChannelHistoryRow[] = [];
  for (const ids of chunks(accountIds)) {
    out.push(
      ...(await all<ChannelHistoryRow>(
        db,
        `SELECT account_id, day, followers, views, videos FROM channel_stats WHERE account_id IN (${marks(ids.length)}) AND day >= ? ORDER BY day`,
        ...ids,
        sinceDay,
      )),
    );
  }
  return out.sort((a, b) => a.day.localeCompare(b.day));
}
