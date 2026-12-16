// SQL shared by voiceovers and videos (both tables belong to media: other features change them
// through media's services): who made a row, the uploaded file and archiving. The rows and
// queries of each table are in voiceovers.repo.ts and videos.repo.ts.
import { run } from "../../platform/db";

export type MediaTable = "videos" | "voiceovers";

// Who made a row, for display: the person (or the person a Claude token works for), and that person's id and photo key.
export const CREATOR = `COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name,
  COALESCE(u.id, t.owner_id) AS created_by_user_id, COALESCE(u.avatar_key, (SELECT avatar_key FROM users WHERE id = t.owner_id)) AS created_by_avatar_key`;
export const CREATOR_JOINS = "LEFT JOIN users u ON u.id = m.created_by LEFT JOIN api_tokens t ON t.id = m.created_by";

/** The uploaded file of a voiceover or video (a video's file also clears "file removed"). */
export const setMediaFile = (db: D1Database, table: MediaTable, id: string, file: { key: string; contentType: string; size: number }) =>
  run(
    db,
    `UPDATE ${table} SET file_key = ?, content_type = ?, size = ?${table === "videos" ? ", file_removed_at = NULL, file_removed_reason = NULL" : ""} WHERE id = ?`,
    file.key,
    file.contentType,
    file.size,
    id,
  );

/** Archive; the number of rows changed (0 when there was nothing live with that id). */
export const archiveMediaRow = async (db: D1Database, table: MediaTable, id: string, archivedAt: string) =>
  (await run(db, `UPDATE ${table} SET archived_at = ? WHERE id = ? AND archived_at IS NULL`, archivedAt, id)).meta.changes;
