// SQL for the platform checks: the stored verdict per video and platform. The facts the rules
// need from the library and the project's other videos come from sounds and media.
import { all, first, run } from "../../platform/db";

export interface CheckRow {
  video_id: string;
  platform: string;
  verdict: string;
  findings_json: string;
  acknowledged_by: string | null;
  acknowledged_at: string | null;
  checked_at: string;
}

export const listVideoChecks = (db: D1Database, videoId: string) => all<CheckRow>(db, "SELECT * FROM video_checks WHERE video_id = ?", videoId);

export const findCheckVerdict = (db: D1Database, videoId: string, platform: string) =>
  first<{ verdict: string }>(db, "SELECT verdict FROM video_checks WHERE video_id = ? AND platform = ?", videoId, platform);

/** Stores a verdict, replacing the one for that video and platform. */
export const upsertVideoCheck = (db: D1Database, c: CheckRow) =>
  run(
    db,
    `INSERT INTO video_checks (video_id, platform, verdict, findings_json, acknowledged_by, acknowledged_at, checked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (video_id, platform) DO UPDATE SET
         verdict = excluded.verdict,
         findings_json = excluded.findings_json,
         acknowledged_by = excluded.acknowledged_by,
         acknowledged_at = excluded.acknowledged_at,
         checked_at = excluded.checked_at`,
    c.video_id,
    c.platform,
    c.verdict,
    c.findings_json,
    c.acknowledged_by,
    c.acknowledged_at,
    c.checked_at,
  );

export const acknowledgeVideoCheck = (db: D1Database, videoId: string, platform: string, by: string, at: string) =>
  run(db, "UPDATE video_checks SET acknowledged_by = ?, acknowledged_at = ? WHERE video_id = ? AND platform = ?", by, at, videoId, platform);
