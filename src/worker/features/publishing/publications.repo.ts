// SQL for publications: one attempt to post a video to one channel, with its state
// (queued, posting, posted, failed, skipped).
import type { PublicationPrivacy, PublicationStatus } from "../../../../shared/contracts/publishing";
import type { Platform } from "../../../../shared/domain/platforms";
import { all, first, run } from "../../platform/db";

export interface PublicationRow {
  id: string;
  video_id: string;
  account_id: string;
  platform: Platform;
  status: PublicationStatus;
  privacy: PublicationPrivacy;
  /** The post's own settings as JSON: TikTok's (shared/domain/tiktok-post.ts), else '{}'. */
  options_json: string;
  platform_post_id: string | null;
  platform_url: string | null;
  scheduled_for: string | null;
  started_at: string | null;
  posted_at: string | null;
  error: string;
  retry_count: number;
  created_at: string;
  updated_at: string;
  /** Set when the platform no longer returned the post at the last stats read (migration 0030). */
  missing_since?: string | null;
  account_name?: string;
  views?: number | null;
}

// Each publication with its channel's name and its latest view count (from publication_stats).
const PUB_SELECT = `SELECT p.*, a.display_name AS account_name,
  (SELECT s.views FROM publication_stats s WHERE s.publication_id = p.id ORDER BY s.day DESC LIMIT 1) AS views
  FROM publications p LEFT JOIN social_accounts a ON a.id = p.account_id`;

export const findPublicationById = (db: D1Database, id: string) => first<PublicationRow>(db, `${PUB_SELECT} WHERE p.id = ?`, id);

export const listVideoPublications = (db: D1Database, videoId: string) =>
  all<PublicationRow>(db, `${PUB_SELECT} WHERE p.video_id = ? ORDER BY p.created_at DESC`, videoId);

/** The publications of many videos, newest first. D1 caps bound parameters per statement,
 *  so this reads in chunks of 90 ids. */
export async function listPublicationsOfVideos(db: D1Database, videoIds: string[]): Promise<PublicationRow[]> {
  const rows: PublicationRow[] = [];
  for (let i = 0; i < videoIds.length; i += 90) {
    const chunk = videoIds.slice(i, i + 90);
    rows.push(...(await all<PublicationRow>(db, `${PUB_SELECT} WHERE p.video_id IN (${chunk.map(() => "?").join(",")}) ORDER BY p.created_at DESC`, ...chunk)));
  }
  return rows;
}

/** The publication of this video on this channel that is not over (failed or skipped). */
export const findActivePublication = (db: D1Database, videoId: string, accountId: string) =>
  first<{ id: string; status: string }>(
    db,
    "SELECT id, status FROM publications WHERE video_id = ? AND account_id = ? AND status NOT IN ('failed','skipped')",
    videoId,
    accountId,
  );

/** The settings of this video's latest post on this channel that had any (a TikTok post's
 *  choices), for sending it again the same way. '{}' when there is none. */
export async function findLatestPublicationOptions(db: D1Database, videoId: string, accountId: string): Promise<string> {
  const row = await first<{ options_json: string }>(
    db,
    "SELECT options_json FROM publications WHERE video_id = ? AND account_id = ? AND options_json <> '{}' ORDER BY created_at DESC LIMIT 1",
    videoId,
    accountId,
  );
  return row?.options_json ?? "{}";
}

/** A hard delete: a publication that never posted leaves nothing worth keeping. */
export const deletePublicationRow = (db: D1Database, id: string) => run(db, "DELETE FROM publications WHERE id = ?", id);

interface NewPublication {
  id: string;
  videoId: string;
  accountId: string;
  platform: Platform;
  privacy: PublicationPrivacy;
  optionsJson: string;
  scheduledFor: string | null;
  createdAt: string;
}

export const insertPublication = (db: D1Database, p: NewPublication) =>
  run(
    db,
    `INSERT INTO publications (id, video_id, account_id, platform, status, privacy, options_json, error, retry_count, scheduled_for, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'queued', ?, ?, '', 0, ?, ?, ?)`,
    p.id,
    p.videoId,
    p.accountId,
    p.platform,
    p.privacy,
    p.optionsJson,
    p.scheduledFor,
    p.createdAt,
    p.createdAt,
  );

interface StatusChange {
  platformPostId: string | null;
  platformUrl: string | null;
  error: string | null;
  at: string;
}

/** Moves a publication to `status`: "posting" stamps started_at once, "posted" stamps
 *  posted_at, "failed" counts a retry. Null fields keep their stored value. */
export const updatePublicationStatusRow = (db: D1Database, id: string, status: PublicationStatus, change: StatusChange) =>
  run(
    db,
    `UPDATE publications SET
       status = ?, platform_post_id = COALESCE(?, platform_post_id),
       platform_url = COALESCE(?, platform_url),
       error = COALESCE(?, error),
       started_at = CASE WHEN ? = 'posting' AND started_at IS NULL THEN ? ELSE started_at END,
       posted_at  = CASE WHEN ? = 'posted'  THEN ? ELSE posted_at END,
       retry_count = retry_count + CASE WHEN ? = 'failed' THEN 1 ELSE 0 END,
       updated_at = ?
     WHERE id = ?`,
    status,
    change.platformPostId,
    change.platformUrl,
    change.error,
    status,
    change.at, // started_at CASE
    status,
    change.at, // posted_at CASE
    status, // retry_count CASE
    change.at,
    id,
  );

/** Moves a queued publication to "posting"; changes nothing (0 rows) when another run got it first. */
export async function claimQueuedPublication(db: D1Database, id: string, at: string): Promise<number> {
  const result = await run(db, "UPDATE publications SET status = 'posting', started_at = ?, updated_at = ? WHERE id = ? AND status = 'queued'", at, at, id);
  return result.meta.changes;
}

/** Fails every publication still "posting" since before `startedBefore`; returns how many. */
export async function failStuckPublications(db: D1Database, at: string, startedBefore: string): Promise<number> {
  const result = await run(
    db,
    "UPDATE publications SET status = 'failed', error = 'The upload was cut off before it finished. Retry it.', retry_count = retry_count + 1, updated_at = ? WHERE status = 'posting' AND started_at < ?",
    at,
    startedBefore,
  );
  return result.meta.changes ?? 0;
}

/** Up to 10 queued publications whose time has come, earliest first. */
export const listDuePublicationIds = (db: D1Database, at: string) =>
  all<{ id: string }>(
    db,
    "SELECT id FROM publications WHERE status = 'queued' AND (scheduled_for IS NULL OR scheduled_for <= ?) ORDER BY scheduled_for ASC LIMIT 10",
    at,
  );

/** Publications of a video still waiting or running. */
export const countPostingPublications = async (db: D1Database, videoId: string): Promise<number> =>
  (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM publications WHERE video_id = ? AND status = 'posting'", videoId))?.n ?? 0;

export const countBusyPublications = async (db: D1Database, videoId: string): Promise<number> =>
  (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM publications WHERE video_id = ? AND status IN ('queued', 'posting')", videoId))?.n ?? 0;

/** The account's posted publications that have a platform post id (the stats read reads these). */
export const listPostedPublicationRows = (db: D1Database, accountId: string) =>
  all<{ id: string; platform_post_id: string; posted_at: string | null }>(
    db,
    "SELECT id, platform_post_id, posted_at FROM publications WHERE account_id = ? AND status = 'posted' AND platform_post_id IS NOT NULL AND platform_post_id <> ''",
    accountId,
  );

/** Records which posted publications the platform returned (missing_since cleared) and which it
 *  did not (missing_since set, kept from the first read that missed it). */
export async function setPublicationsMissingRows(db: D1Database, found: string[], missing: string[], at: string): Promise<void> {
  const statements = [
    ...found.map((id) => db.prepare("UPDATE publications SET missing_since = NULL WHERE id = ? AND missing_since IS NOT NULL").bind(id)),
    ...missing.map((id) => db.prepare("UPDATE publications SET missing_since = COALESCE(missing_since, ?) WHERE id = ?").bind(at, id)),
  ];
  for (let i = 0; i < statements.length; i += 50) await db.batch(statements.slice(i, i + 50));
}

/** A publication with its video's title and project, for list_publications. */
export interface PublicationListRow extends PublicationRow {
  video_title: string;
  project_id: string;
}

const PUB_LIST_SELECT = `SELECT p.*, a.display_name AS account_name, v.title AS video_title, v.project_id AS project_id,
  (SELECT s.views FROM publication_stats s WHERE s.publication_id = p.id ORDER BY s.day DESC LIMIT 1) AS views
  FROM publications p JOIN videos v ON v.id = p.video_id LEFT JOIN social_accounts a ON a.id = p.account_id`;

/** The publications of a project or of one video, newest schedule first, at most `limit`. */
export const listPublicationRows = (db: D1Database, filter: { projectId?: string; videoId?: string; status?: string }, limit: number) => {
  const where: string[] = [];
  const binds: unknown[] = [];
  if (filter.projectId) {
    where.push("v.project_id = ?");
    binds.push(filter.projectId);
  }
  if (filter.videoId) {
    where.push("p.video_id = ?");
    binds.push(filter.videoId);
  }
  if (filter.status) {
    where.push("p.status = ?");
    binds.push(filter.status);
  }
  return all<PublicationListRow>(
    db,
    `${PUB_LIST_SELECT} ${where.length ? `WHERE ${where.join(" AND ")}` : ""} ORDER BY COALESCE(p.scheduled_for, p.created_at) DESC LIMIT ${Math.trunc(limit)}`,
    ...binds,
  );
};

/** Moves a queued publication to a new time; 0 rows when it is no longer queued. */
export async function rescheduleQueuedPublication(db: D1Database, id: string, scheduledFor: string, at: string): Promise<number> {
  const result = await run(db, "UPDATE publications SET scheduled_for = ?, updated_at = ? WHERE id = ? AND status = 'queued'", scheduledFor, at, id);
  return result.meta.changes;
}
