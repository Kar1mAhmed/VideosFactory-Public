// SQL of footage jobs (the footage_jobs table). Rows in, rows out; the rules are in footage.service.ts.
import type { FootageKind, FootageStatus } from "../../../../shared/contracts/footage";
import { all, first, run } from "../../platform/db";

export interface FootageJobRow {
  id: string;
  project_id: string;
  kind: FootageKind;
  status: FootageStatus;
  title: string;
  input_json: string;
  files_json: string;
  expected: number;
  clips: number;
  account: string | null;
  call_id: string | null;
  error: string;
  created_by: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export const findFootageJob = (db: D1Database, id: string) => first<FootageJobRow>(db, "SELECT * FROM footage_jobs WHERE id = ?", id);

export const listFootageJobRows = (db: D1Database, projectId: string, limit: number) =>
  all<FootageJobRow>(db, "SELECT * FROM footage_jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?", projectId, limit);

export const insertFootageJob = (
  db: D1Database,
  r: {
    id: string;
    project_id: string;
    kind: FootageKind;
    title: string;
    input_json: string;
    expected: number;
    clips: number;
    created_by: string | null;
    created_at: string;
  },
) =>
  run(
    db,
    "INSERT INTO footage_jobs (id, project_id, kind, status, title, input_json, expected, clips, created_by, created_at) VALUES (?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?)",
    r.id,
    r.project_id,
    r.kind,
    r.title,
    r.input_json,
    r.expected,
    r.clips,
    r.created_by,
    r.created_at,
  );

export const setFootageRunning = (db: D1Database, id: string, job: { callId: string; account: string; startedAt: string }) =>
  run(
    db,
    "UPDATE footage_jobs SET status = 'running', call_id = ?, account = ?, started_at = ? WHERE id = ? AND status = 'queued'",
    job.callId,
    job.account,
    job.startedAt,
    id,
  );

export const setFootageFailed = (db: D1Database, id: string, error: string, finishedAt: string) =>
  run(db, "UPDATE footage_jobs SET status = 'failed', error = ?, finished_at = ? WHERE id = ? AND status IN ('queued', 'running')", error, finishedAt, id);

export const setFootageReady = (db: D1Database, id: string, finishedAt: string) =>
  run(db, "UPDATE footage_jobs SET status = 'ready', error = '', finished_at = ? WHERE id = ?", finishedAt, id);

// Read, change and write in one statement so two uploads at once cannot lose each other.
export const putFootageFileEntry = (db: D1Database, id: string, entry: { name: string; size: number; contentType: string }) =>
  run(
    db,
    `UPDATE footage_jobs SET files_json = (
       SELECT json_group_array(json(v)) FROM (
         SELECT value AS v FROM json_each(files_json) WHERE json_extract(value, '$.name') <> ?1
         UNION ALL SELECT ?2
       )
     ) WHERE id = ?3`,
    entry.name,
    JSON.stringify(entry),
    id,
  );
