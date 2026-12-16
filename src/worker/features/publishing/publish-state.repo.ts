// SQL for where a video is published: the posts a person recorded by hand and whether a video is
// live anywhere. The video status that follows it is changed through media, which owns videos.
import type { Platform } from "../../../../shared/domain/platforms";
import { all, first, run } from "../../platform/db";

export interface ManualPostRow {
  id: string;
  video_id: string;
  platform: Platform;
  url: string;
  created_by: string;
  created_at: string;
}

/** The hand-recorded posts of many videos, newest first, read in chunks of 90 ids. */
export async function listManualPostsOfVideos(db: D1Database, videoIds: string[]): Promise<ManualPostRow[]> {
  const rows: ManualPostRow[] = [];
  for (let i = 0; i < videoIds.length; i += 90) {
    const chunk = videoIds.slice(i, i + 90);
    rows.push(
      ...(await all<ManualPostRow>(db, `SELECT * FROM manual_posts WHERE video_id IN (${chunk.map(() => "?").join(",")}) ORDER BY created_at DESC`, ...chunk)),
    );
  }
  return rows;
}

export const findManualPost = (db: D1Database, id: string) => first<ManualPostRow>(db, "SELECT * FROM manual_posts WHERE id = ?", id);

export const insertManualPost = (db: D1Database, p: ManualPostRow) =>
  run(
    db,
    "INSERT INTO manual_posts (id, video_id, platform, url, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    p.id,
    p.video_id,
    p.platform,
    p.url,
    p.created_by,
    p.created_at,
  );

/** A hard delete: a post recorded by mistake leaves nothing worth keeping. */
export const deleteManualPostRow = (db: D1Database, id: string) => run(db, "DELETE FROM manual_posts WHERE id = ?", id);

/** Posted publications plus hand-recorded posts of one video. */
export async function countLivePosts(db: D1Database, videoId: string): Promise<number> {
  const r = await first<{ n: number }>(
    db,
    "SELECT (SELECT COUNT(*) FROM publications WHERE video_id = ? AND status = 'posted') + (SELECT COUNT(*) FROM manual_posts WHERE video_id = ?) AS n",
    videoId,
    videoId,
  );
  return r?.n ?? 0;
}
