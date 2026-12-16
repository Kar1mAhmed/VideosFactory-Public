// SQL of the videos table (media owns it): the rows, a new video, its details and files, and the
// changes other features make through media's services. Rows in, rows out.
import type { VideoStatus } from "../../../../shared/contracts/media";
import { all, first, run } from "../../platform/db";
import { CREATOR, CREATOR_JOINS } from "./media.repo";

/** A video rendered from a source package, as the package's page lists it. */
export interface VideoOfSourceRow {
  id: string;
  title: string;
  status: string;
  source_version: number | null;
  file_key: string | null;
  file_removed_at: string | null;
}

export interface VideoRow {
  id: string;
  project_id: string;
  project_name?: string;
  title: string;
  description: string;
  script: string;
  status: VideoStatus;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  file_key: string | null;
  content_type: string | null;
  size: number;
  poster_key: string | null;
  voiceover_id: string | null;
  script_id: string | null;
  style_name: string;
  style_version: number | null;
  sounds_json: string;
  images_json?: string;
  captions_json?: string;
  notes: string;
  source_id: string | null;
  source_version: number | null;
  file_removed_at: string | null;
  file_removed_reason: string | null;
  preview_key: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  created_by_user_id?: string | null;
  created_by_avatar_key?: string | null;
  created_at: string;
  updated_at: string;
}

const VIDEO_SELECT = `SELECT m.*, p.name AS project_name, ${CREATOR} FROM videos m JOIN projects p ON p.id = m.project_id ${CREATOR_JOINS}`;

/** Newest first. `status` must already be a valid status. */
/** `projectIds` limits the list to those projects (a creator's own); an empty list finds nothing. */
export function listVideoRows(db: D1Database, filter: { projectId?: string; projectIds?: string[]; status?: VideoStatus }): Promise<VideoRow[]> {
  const where = ["m.archived_at IS NULL"];
  const binds: string[] = [];
  if (filter.projectIds) {
    if (!filter.projectIds.length) return Promise.resolve([]);
    where.push(`m.project_id IN (${filter.projectIds.map(() => "?").join(", ")})`);
    binds.push(...filter.projectIds);
  }
  if (filter.projectId) {
    where.push("m.project_id = ?");
    binds.push(filter.projectId);
  }
  if (filter.status) {
    where.push("m.status = ?");
    binds.push(filter.status);
  }
  return all<VideoRow>(db, `${VIDEO_SELECT} WHERE ${where.join(" AND ")} ORDER BY m.created_at DESC LIMIT 2000`, ...binds);
}

export const findVideoById = (db: D1Database, id: string) => first<VideoRow>(db, `${VIDEO_SELECT} WHERE m.archived_at IS NULL AND m.id = ?`, id);

interface VideoFields {
  title: string;
  description: string;
  script: string;
  status: VideoStatus;
  duration_ms: number | null;
  fps: number | null;
  sounds_json: string;
  images_json: string;
  captions_json: string;
  notes: string;
}

interface NewVideo extends VideoFields {
  id: string;
  project_id: string;
  width: number | null;
  height: number | null;
  voiceover_id: string | null;
  script_id: string | null;
  style_name: string;
  style_version: number | null;
  created_by: string | null;
  created_at: string;
}

export const insertVideo = (db: D1Database, r: NewVideo) =>
  run(
    db,
    `INSERT INTO videos (id, project_id, title, description, script, status, duration_ms, width, height, fps, voiceover_id, script_id, style_name, style_version, sounds_json, images_json, captions_json, notes, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.id,
    r.project_id,
    r.title,
    r.description,
    r.script,
    r.status,
    r.duration_ms,
    r.width,
    r.height,
    r.fps,
    r.voiceover_id,
    r.script_id,
    r.style_name,
    r.style_version,
    r.sounds_json,
    r.images_json,
    r.captions_json,
    r.notes,
    r.created_by,
    r.created_at,
    r.created_at,
  );

// A status set here (by a person or a session) leaves published, or keeps it; only staying
// published keeps the status it was published from, so published_from never outlives it.
export const updateVideoDetails = (db: D1Database, id: string, f: VideoFields, updatedAt: string) =>
  run(
    db,
    `UPDATE videos SET title = ?, description = ?, script = ?, status = ?, published_from = CASE WHEN ? = 'published' THEN published_from ELSE NULL END,
       duration_ms = ?, fps = ?, sounds_json = ?, images_json = ?, captions_json = ?, notes = ?, updated_at = ? WHERE id = ?`,
    f.title,
    f.description,
    f.script,
    f.status,
    f.status,
    f.duration_ms,
    f.fps,
    f.sounds_json,
    f.images_json,
    f.captions_json,
    f.notes,
    updatedAt,
    id,
  );

// A new poster or preview changes updated_at, which the dashboard puts in the file's URL so a cached old copy is not shown.
export const setVideoPoster = (db: D1Database, id: string, key: string, at: string) =>
  run(db, "UPDATE videos SET poster_key = ?, updated_at = ? WHERE id = ?", key, at, id);
export const setVideoPreview = (db: D1Database, id: string, key: string, at: string) =>
  run(db, "UPDATE videos SET preview_key = ?, updated_at = ? WHERE id = ?", key, at, id);

/** A new file in place of the current one. The poster and preview belonged to the old render, so they are cleared too. */
export const setReplacedVideoFile = (db: D1Database, id: string, file: { key: string; contentType: string; size: number }, at: string) =>
  run(
    db,
    "UPDATE videos SET file_key = ?, content_type = ?, size = ?, file_removed_at = NULL, file_removed_reason = NULL, poster_key = NULL, preview_key = NULL, updated_at = ? WHERE id = ?",
    file.key,
    file.contentType,
    file.size,
    at,
    id,
  );

/** What a new render can change besides the details: its voiceover and frame size (null keeps the current value). */
export const setVideoRender = (db: D1Database, id: string, r: { voiceover_id: string | null; width: number | null; height: number | null }, at: string) =>
  run(
    db,
    "UPDATE videos SET voiceover_id = COALESCE(?, voiceover_id), width = COALESCE(?, width), height = COALESCE(?, height), updated_at = ? WHERE id = ?",
    r.voiceover_id,
    r.width,
    r.height,
    at,
    id,
  );
export const setDirectVideoFile = (db: D1Database, id: string, key: string, contentType: string, size: number) =>
  run(
    db,
    "UPDATE videos SET file_key = ?, content_type = ?, size = ?, file_removed_at = NULL, file_removed_reason = NULL WHERE id = ?",
    key,
    contentType,
    size,
    id,
  );

// ---- what other features change on a video ----

// The status that follows publishing: a video live anywhere is published. Each change to
// published keeps the status it replaces in published_from (SQLite reads `status` before the
// update), and the way back restores it: approved when it is unknown (published before 0028).
export const markVideoPublished = (db: D1Database, videoId: string, at: string) =>
  run(db, "UPDATE videos SET published_from = status, status = 'published', updated_at = ? WHERE id = ? AND status <> 'published'", at, videoId);

export const markApprovedVideoPublished = (db: D1Database, videoId: string, at: string) =>
  run(db, "UPDATE videos SET published_from = status, status = 'published', updated_at = ? WHERE id = ? AND status = 'approved'", at, videoId);

export const restoreVideoStatusBeforePublished = (db: D1Database, videoId: string, at: string) =>
  run(
    db,
    "UPDATE videos SET status = COALESCE(published_from, 'approved'), published_from = NULL, updated_at = ? WHERE id = ? AND status = 'published'",
    at,
    videoId,
  );

export const setVideoSource = (db: D1Database, videoId: string, source: { id: string; version: number }, at: string) =>
  run(db, "UPDATE videos SET source_id = ?, source_version = ?, updated_at = ? WHERE id = ?", source.id, source.version, at, videoId);

export const markVideoFileRemoved = (db: D1Database, videoId: string, at: string) =>
  run(db, "UPDATE videos SET file_key = NULL, file_removed_at = ?, file_removed_reason = 'manual', updated_at = ? WHERE id = ?", at, at, videoId);

/**
 * The storage cleanup took the video's objects away: the file key is cleared (and the poster and
 * preview keys when those objects go too), with the time and the reason. Only while the video
 * still has that very file, so a new render uploaded meanwhile is never marked removed. The
 * number of rows changed (0 or 1).
 */
export async function markVideoFilesCleaned(
  db: D1Database,
  videoId: string,
  c: { fileKey: string; clearPoster: boolean; clearPreview: boolean; at: string },
): Promise<number> {
  const r = await run(
    db,
    `UPDATE videos SET file_key = NULL, file_removed_at = ?, file_removed_reason = 'auto-cleanup'${c.clearPoster ? ", poster_key = NULL" : ""}${c.clearPreview ? ", preview_key = NULL" : ""}, updated_at = ?
     WHERE id = ? AND file_key = ? AND archived_at IS NULL AND status = 'published'`,
    c.at,
    c.at,
    videoId,
    c.fileKey,
  );
  return r.meta.changes;
}

/** Published videos that still have a file in storage, oldest first: what the storage cleanup looks at. */
export const listPublishedVideosWithFile = (db: D1Database, limit: number) =>
  all<VideoRow>(
    db,
    `SELECT m.*, p.name AS project_name FROM videos m JOIN projects p ON p.id = m.project_id
     WHERE m.archived_at IS NULL AND m.status = 'published' AND m.file_key IS NOT NULL ORDER BY m.created_at LIMIT ?`,
    limit,
  );

// ---- what the platform checks read about a project's other videos ----

/** The scripts of the project's latest other videos, newest first. */
export const listRecentVideoScripts = (db: D1Database, q: { projectId: string; exceptVideoId: string; limit: number }) =>
  all<{ script: string; title: string }>(
    db,
    "SELECT script, title FROM videos WHERE project_id = ? AND id != ? AND archived_at IS NULL ORDER BY created_at DESC LIMIT ?",
    q.projectId,
    q.exceptVideoId,
    q.limit,
  );

/** The title and script of each of these videos (any order). D1 caps bound parameters, so this reads in chunks of 90. */
export async function listVideoScriptsByIds(db: D1Database, ids: string[]): Promise<{ id: string; title: string; script: string }[]> {
  const rows: { id: string; title: string; script: string }[] = [];
  for (let i = 0; i < ids.length; i += 90) {
    const chunk = ids.slice(i, i + 90);
    rows.push(
      ...(await all<{ id: string; title: string; script: string }>(
        db,
        `SELECT id, title, script FROM videos WHERE id IN (${chunk.map(() => "?").join(",")})`,
        ...chunk,
      )),
    );
  }
  return rows;
}

/** How many videos the project made on one day ("YYYY-MM-DD"). */
export async function countProjectVideosOnDay(db: D1Database, projectId: string, day: string): Promise<number> {
  const today = await first<{ n: number }>(
    db,
    "SELECT COUNT(*) AS n FROM videos WHERE project_id = ? AND created_at LIKE ? AND archived_at IS NULL",
    projectId,
    `${day}%`,
  );
  return today?.n ?? 0;
}

export const countProjectVideosByStatus = (db: D1Database, projectId: string) =>
  all<{ status: string; n: number }>(db, "SELECT status, COUNT(*) AS n FROM videos WHERE project_id = ? AND archived_at IS NULL GROUP BY status", projectId);

// ---- what sources read about the videos made from a package ----

export const findActiveVideoProject = (db: D1Database, videoId: string) =>
  first<{ id: string; project_id: string }>(db, "SELECT id, project_id FROM videos WHERE id = ? AND archived_at IS NULL", videoId);

export const findVideoSourceId = (db: D1Database, videoId: string) =>
  first<{ source_id: string | null }>(db, "SELECT source_id FROM videos WHERE id = ? AND archived_at IS NULL", videoId);

export const countVideosWithRemovedFile = (db: D1Database, sourceId: string) =>
  first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM videos WHERE source_id = ? AND archived_at IS NULL AND file_removed_at IS NOT NULL", sourceId);

export const listVideosOfSource = (db: D1Database, sourceId: string) =>
  all<VideoOfSourceRow>(
    db,
    "SELECT id, title, status, source_version, file_key, file_removed_at FROM videos WHERE source_id = ? AND archived_at IS NULL ORDER BY created_at",
    sourceId,
  );
