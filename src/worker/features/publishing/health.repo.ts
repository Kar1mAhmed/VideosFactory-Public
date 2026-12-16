// SQL for channel health: the hand-entered facts per channel (monetization, own pace limit), the
// strikes and warnings a person recorded, the last status, and the counts read from publications
// and video_checks (both owned by publishing).
import type { HealthStatus, IncidentKind, MonetizationState } from "../../../../shared/domain/channel-health";
import { all, first, run } from "../../platform/db";

export interface ChannelHealthRow {
  account_id: string;
  monetization: MonetizationState;
  monetization_note: string;
  monetization_set_by: string;
  monetization_set_at: string | null;
  daily_limit: number | null;
  last_status: HealthStatus;
  status_reason: string;
  status_since: string | null;
  updated_at: string;
}

export interface ChannelIncidentRow {
  id: string;
  account_id: string;
  kind: IncidentKind;
  happened_on: string;
  note: string;
  created_by: string;
  created_at: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

export const listChannelHealthRows = (db: D1Database) => all<ChannelHealthRow>(db, "SELECT * FROM channel_health");

/** Monetization, as a person sets it. Creates the channel's row when it has none. */
export const upsertMonetization = (db: D1Database, accountId: string, m: { state: MonetizationState; note: string; by: string; at: string }) =>
  run(
    db,
    `INSERT INTO channel_health (account_id, monetization, monetization_note, monetization_set_by, monetization_set_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (account_id) DO UPDATE SET monetization = excluded.monetization, monetization_note = excluded.monetization_note,
         monetization_set_by = excluded.monetization_set_by, monetization_set_at = excluded.monetization_set_at, updated_at = excluded.updated_at`,
    accountId,
    m.state,
    m.note,
    m.by,
    m.at,
    m.at,
  );

/** The channel's own uploads-a-day limit; null goes back to the platform's default. */
export const upsertDailyLimit = (db: D1Database, accountId: string, limit: number | null, at: string) =>
  run(
    db,
    `INSERT INTO channel_health (account_id, daily_limit, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (account_id) DO UPDATE SET daily_limit = excluded.daily_limit, updated_at = excluded.updated_at`,
    accountId,
    limit,
    at,
  );

/** Records a new status, only when it differs from the stored one (or none is stored).
 *  Returns true when this call changed it, so two reads at once log the change once. */
export async function recordHealthStatus(db: D1Database, accountId: string, s: { status: HealthStatus; reason: string; at: string }): Promise<boolean> {
  const r = await run(
    db,
    `INSERT INTO channel_health (account_id, last_status, status_reason, status_since, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (account_id) DO UPDATE SET last_status = excluded.last_status, status_reason = excluded.status_reason,
         status_since = excluded.status_since, updated_at = excluded.updated_at
       WHERE channel_health.last_status <> excluded.last_status OR channel_health.status_since IS NULL`,
    accountId,
    s.status,
    s.reason,
    s.at,
    s.at,
  );
  return (r.meta.changes ?? 0) > 0;
}

/** Every incident still unresolved, and those resolved since `since`. Newest first. */
export const listChannelIncidentRows = (db: D1Database, since: string) =>
  all<ChannelIncidentRow>(
    db,
    "SELECT * FROM channel_incidents WHERE resolved_at IS NULL OR resolved_at >= ? ORDER BY happened_on DESC, created_at DESC",
    since,
  );

export const findChannelIncident = (db: D1Database, id: string) => first<ChannelIncidentRow>(db, "SELECT * FROM channel_incidents WHERE id = ?", id);

export const insertChannelIncident = (db: D1Database, i: Omit<ChannelIncidentRow, "resolved_at" | "resolved_by">) =>
  run(
    db,
    "INSERT INTO channel_incidents (id, account_id, kind, happened_on, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    i.id,
    i.account_id,
    i.kind,
    i.happened_on,
    i.note,
    i.created_by,
    i.created_at,
  );

export const resolveChannelIncidentRow = (db: D1Database, id: string, by: string, at: string) =>
  run(db, "UPDATE channel_incidents SET resolved_at = ?, resolved_by = ? WHERE id = ? AND resolved_at IS NULL", at, by, id);

/** Posted uploads per channel since `weekAgo`, and how many of them since `dayAgo`. */
export const countRecentUploads = (db: D1Database, dayAgo: string, weekAgo: string) =>
  all<{ account_id: string; day: number; week: number }>(
    db,
    `SELECT account_id, SUM(CASE WHEN posted_at >= ? THEN 1 ELSE 0 END) AS day, COUNT(*) AS week
       FROM publications WHERE status = 'posted' AND posted_at >= ? GROUP BY account_id`,
    dayAgo,
    weekAgo,
  );

/** Each channel's newest posted videos (at most `limit` per channel), newest first, with the
 *  gate's verdict for that video on the channel's platform (null when never checked). */
export const listNewestPostedVideos = (db: D1Database, limit: number) =>
  all<{ account_id: string; video_id: string; verdict: string | null }>(
    db,
    `SELECT account_id, video_id, verdict FROM (
       SELECT p.account_id, p.video_id, c.verdict,
         ROW_NUMBER() OVER (PARTITION BY p.account_id ORDER BY COALESCE(p.posted_at, p.updated_at) DESC) AS n
       FROM publications p LEFT JOIN video_checks c ON c.video_id = p.video_id AND c.platform = p.platform
       WHERE p.status = 'posted'
     ) WHERE n <= ? ORDER BY account_id, n`,
    limit,
  );
