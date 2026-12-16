// SQL of the voiceovers table (media owns it): the rows, a new take, its details and the job
// columns of a voiceover made on the local voice models. Rows in, rows out.
import type { VoiceoverJobStatus } from "../../../../shared/contracts/media";
import { all, first, run } from "../../platform/db";
import { CREATOR, CREATOR_JOINS } from "./media.repo";

export interface VoiceoverRow {
  id: string;
  project_id: string;
  project_name?: string;
  video_id: string | null;
  video_title?: string | null;
  script_id: string | null;
  title: string;
  script: string;
  language: string;
  voice_id: string;
  voice_name: string;
  model: string;
  settings_json: string;
  duration_ms: number | null;
  file_key: string | null;
  content_type: string | null;
  size: number;
  notes: string;
  created_by: string | null;
  created_by_name?: string | null;
  created_by_user_id?: string | null;
  created_by_avatar_key?: string | null;
  created_at: string;
  provider: string;
  job_status: VoiceoverJobStatus | null;
  job_id: string | null;
  job_account: string | null;
  job_error: string;
  job_started_at: string | null;
  words_key: string | null;
}

const VO_SELECT = `SELECT m.*, p.name AS project_name, v.title AS video_title, ${CREATOR}
  FROM voiceovers m JOIN projects p ON p.id = m.project_id LEFT JOIN videos v ON v.id = m.video_id ${CREATOR_JOINS}`;

/** Voiceovers of one project, or of all; `projectIds` limits them to those projects (a creator's own). */
export const listVoiceoverRows = (db: D1Database, projectId?: string, projectIds?: string[]) => {
  if (projectIds && !projectIds.length) return Promise.resolve([] as VoiceoverRow[]);
  const where = ["m.archived_at IS NULL"];
  const binds: string[] = [];
  if (projectId) {
    where.push("m.project_id = ?");
    binds.push(projectId);
  }
  if (projectIds) {
    where.push(`m.project_id IN (${projectIds.map(() => "?").join(", ")})`);
    binds.push(...projectIds);
  }
  return all<VoiceoverRow>(db, `${VO_SELECT} WHERE ${where.join(" AND ")} ORDER BY m.created_at DESC LIMIT 2000`, ...binds);
};

export const findVoiceoverById = (db: D1Database, id: string) => first<VoiceoverRow>(db, `${VO_SELECT} WHERE m.archived_at IS NULL AND m.id = ?`, id);

interface NewVoiceover {
  id: string;
  project_id: string;
  video_id: string | null;
  script_id: string | null;
  title: string;
  script: string;
  language: string;
  voice_id: string;
  voice_name: string;
  model: string;
  settings_json: string;
  duration_ms: number | null;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export const insertVoiceover = (db: D1Database, r: NewVoiceover) =>
  run(
    db,
    `INSERT INTO voiceovers (id, project_id, video_id, script_id, title, script, language, voice_id, voice_name, model, settings_json, duration_ms, notes, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    r.id,
    r.project_id,
    r.video_id,
    r.script_id,
    r.title,
    r.script,
    r.language,
    r.voice_id,
    r.voice_name,
    r.model,
    r.settings_json,
    r.duration_ms,
    r.notes,
    r.created_by,
    r.created_at,
  );

export const updateVoiceoverDetails = (db: D1Database, id: string, title: string, notes: string) =>
  run(db, "UPDATE voiceovers SET title = ?, notes = ? WHERE id = ?", title, notes, id);

/** After the MP3 arrived: the job is done. A late result also clears an earlier failure verdict. */
export const markVoiceoverJobReady = (db: D1Database, id: string) =>
  run(
    db,
    "UPDATE voiceovers SET job_status = 'ready', job_error = '' WHERE id = ? AND job_status IN ('queued', 'running', 'failed') AND file_key IS NOT NULL",
    id,
  );

export const setVoiceoverVideo = (db: D1Database, voiceoverId: string, videoId: string) =>
  run(db, "UPDATE voiceovers SET video_id = ? WHERE id = ?", videoId, voiceoverId);

// ---- voice jobs: the job columns of a voiceover made on the local voice models ----

export const setVoiceoverQueued = (db: D1Database, id: string) => run(db, "UPDATE voiceovers SET provider = 'modal', job_status = 'queued' WHERE id = ?", id);

export const setVoiceoverJobRunning = (db: D1Database, id: string, job: { callId: string; account: string; startedAt: string }) =>
  run(
    db,
    "UPDATE voiceovers SET job_status = 'running', job_id = ?, job_account = ?, job_started_at = ? WHERE id = ? AND job_status = 'queued'",
    job.callId,
    job.account,
    job.startedAt,
    id,
  );

export const setVoiceoverJobFailed = (db: D1Database, id: string, error: string) =>
  run(db, "UPDATE voiceovers SET job_status = 'failed', job_error = ? WHERE id = ? AND job_status IN ('queued', 'running')", error, id);

export const setVoiceoverWords = (db: D1Database, id: string, key: string, durationMs: number | null) =>
  run(db, "UPDATE voiceovers SET words_key = ?, duration_ms = COALESCE(?, duration_ms) WHERE id = ?", key, durationMs, id);

// ---- what other features read about a project's voiceovers ----

export const countProjectVoiceovers = async (db: D1Database, projectId: string): Promise<number> =>
  (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM voiceovers WHERE project_id = ? AND archived_at IS NULL", projectId))?.n ?? 0;

/** The project's voiceovers with a file, the one named first, then the newest (at most 25). */
export const listVoiceoverFilesForMatch = (db: D1Database, voiceoverId: string, projectId: string) =>
  all<{ id: string; file_key: string }>(
    db,
    "SELECT id, file_key FROM voiceovers WHERE file_key IS NOT NULL AND archived_at IS NULL AND (id = ? OR project_id = ?) ORDER BY (id = ?) DESC, created_at DESC LIMIT 25",
    voiceoverId,
    projectId,
    voiceoverId,
  );
