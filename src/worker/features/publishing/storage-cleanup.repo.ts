// SQL of the storage cleanup. The one thing it reads outside publishing is where else a video's
// storage keys are used: a read-only guard that has to see every table that stores an R2 key,
// so a shared object is never deleted. It writes nothing; the video's file is cleared through media.
import { all } from "../../platform/db";

/** Every column that stores an R2 object key, as [table, column]. videos is read apart: it excludes the video itself. */
const KEY_COLUMNS: [string, string][] = [
  ["voiceovers", "file_key"],
  ["voiceovers", "words_key"],
  ["sounds", "file_key"],
  ["images", "file_key"],
  ["idea_images", "file_key"],
  ["components", "preview_key"],
  ["users", "avatar_key"],
];

/** Which of `keys` another row also stores: in another video, or in any other table that keeps a key. */
export async function findKeysUsedElsewhere(db: D1Database, videoId: string, keys: string[]): Promise<Set<string>> {
  const used = new Set<string>();
  if (!keys.length) return used;
  const marks = keys.map(() => "?").join(",");
  const rows = await Promise.all([
    all<{ k: string }>(
      db,
      `SELECT file_key AS k FROM videos WHERE id != ? AND file_key IN (${marks})
       UNION SELECT poster_key FROM videos WHERE id != ? AND poster_key IN (${marks})
       UNION SELECT preview_key FROM videos WHERE id != ? AND preview_key IN (${marks})`,
      videoId,
      ...keys,
      videoId,
      ...keys,
      videoId,
      ...keys,
    ),
    ...KEY_COLUMNS.map(([table, column]) => all<{ k: string }>(db, `SELECT ${column} AS k FROM ${table} WHERE ${column} IN (${marks})`, ...keys)),
  ]);
  for (const list of rows) for (const r of list) used.add(r.k);
  return used;
}
