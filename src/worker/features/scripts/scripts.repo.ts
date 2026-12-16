// SQL of scripts: scripts and their versions, script_comments and script_requests. Rows in,
// rows out; the rules are in scripts.service.ts.
import type { CommentScope, CommentStatus, RequestKind, RequestStatus, ScriptStatus } from "../../../../shared/contracts/scripts";
import { all, batch, first, run } from "../../platform/db";
import type { Actor } from "../../platform/env";

export interface ScriptRow {
  id: string;
  project_id: string;
  project_name?: string;
  title: string;
  body: string;
  notes: string;
  status: ScriptStatus;
  version: number;
  request_id: string | null;
  voiceover_id: string | null;
  video_id: string | null;
  voiceover_title?: string | null;
  voiceover_has_file?: number | null;
  video_title?: string | null;
  video_status?: string | null;
  decided_by: string;
  decided_at: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  open_comments?: number;
  all_comments?: number;
}

export interface CommentRow {
  id: string;
  project_id: string;
  script_id: string | null;
  scope: CommentScope;
  quote: string;
  body: string;
  status: CommentStatus;
  reply: string;
  applied_to_project: number;
  author_kind: string;
  author_name: string;
  resolved_by: string;
  created_at: string;
  resolved_at: string | null;
  script_title?: string | null;
}

export interface RequestRow {
  id: string;
  project_id: string;
  kind: RequestKind;
  count: number;
  brief: string;
  status: RequestStatus;
  result: string;
  created_by_name: string;
  created_at: string;
  closed_at: string | null;
  written?: number;
}

export interface ScriptVersionRow {
  version: number;
  title: string;
  body: string;
  note: string;
  actor_kind: string;
  actor_name: string;
  created_at: string;
}

// ---- scripts ----

const SELECT = `SELECT s.*, p.name AS project_name,
    vo.title AS voiceover_title, CASE WHEN vo.file_key IS NULL THEN 0 ELSE 1 END AS voiceover_has_file,
    vd.title AS video_title, vd.status AS video_status,
    COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name,
    (SELECT COUNT(*) FROM script_comments c WHERE c.script_id = s.id AND c.status = 'open') AS open_comments,
    (SELECT COUNT(*) FROM script_comments c WHERE c.script_id = s.id) AS all_comments
  FROM scripts s JOIN projects p ON p.id = s.project_id
  LEFT JOIN voiceovers vo ON vo.id = s.voiceover_id AND vo.archived_at IS NULL
  LEFT JOIN videos vd ON vd.id = s.video_id AND vd.archived_at IS NULL
  LEFT JOIN users u ON u.id = s.created_by LEFT JOIN api_tokens t ON t.id = s.created_by`;

/** A project's scripts, newest first, optionally of one status (at most 1000). */
export function listScriptRows(db: D1Database, projectId: string, status?: ScriptStatus): Promise<ScriptRow[]> {
  const where = ["s.archived_at IS NULL", "s.project_id = ?"];
  const binds: string[] = [projectId];
  if (status) {
    where.push("s.status = ?");
    binds.push(status);
  }
  return all<ScriptRow>(db, `${SELECT} WHERE ${where.join(" AND ")} ORDER BY s.created_at DESC LIMIT 1000`, ...binds);
}

/** How many of a project's live scripts wait for a person's review. */
export const countScriptsInReview = async (db: D1Database, projectId: string): Promise<number> =>
  (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM scripts WHERE project_id = ? AND archived_at IS NULL AND status = 'review'", projectId))?.n ?? 0;

export const findScriptRow = (db: D1Database, id: string) => first<ScriptRow>(db, `${SELECT} WHERE s.archived_at IS NULL AND s.id = ?`, id);

export const listScriptVersionRows = (db: D1Database, scriptId: string) =>
  all<ScriptVersionRow>(
    db,
    "SELECT version, title, body, note, actor_kind, actor_name, created_at FROM script_versions WHERE script_id = ? ORDER BY version DESC",
    scriptId,
  );

const versionStmt = (
  db: D1Database,
  v: { id: string; scriptId: string; version: number; title: string; body: string; note: string; at: string },
  actor: Actor,
) =>
  db
    .prepare("INSERT INTO script_versions (id, script_id, version, title, body, note, actor_kind, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(v.id, v.scriptId, v.version, v.title, v.body, v.note, actor.kind, actor.name, v.at);

export interface NewScript {
  id: string;
  /** The id of its version 1 row. */
  versionId: string;
  projectId: string;
  title: string;
  body: string;
  notes: string;
  status: ScriptStatus;
  requestId: string | null;
  decidedBy: string;
  decidedAt: string | null;
  at: string;
}

/** New scripts, each with its first version, in one batch. */
export async function insertScripts(db: D1Database, scripts: NewScript[], actor: Actor): Promise<void> {
  const statements: D1PreparedStatement[] = [];
  for (const s of scripts) {
    statements.push(
      db
        .prepare(
          `INSERT INTO scripts (id, project_id, title, body, notes, status, version, request_id, decided_by, decided_at, created_by, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(s.id, s.projectId, s.title, s.body, s.notes, s.status, s.requestId, s.decidedBy, s.decidedAt, actor.id, s.at, s.at),
      versionStmt(db, { id: s.versionId, scriptId: s.id, version: 1, title: s.title, body: s.body, note: "First draft", at: s.at }, actor),
    );
  }
  await batch(db, statements);
}

/** Save a script's text and status; with `newVersion`, the text is also kept as version `version` (row `newVersion.id`). */
export async function updateScriptText(
  db: D1Database,
  s: {
    id: string;
    title: string;
    body: string;
    notes: string;
    status: ScriptStatus;
    version: number;
    newVersion: { id: string; note: string } | null;
    /** Set when the edit itself decided the script (an automatic approval). */
    decidedBy?: string;
    at: string;
  },
  actor: Actor,
): Promise<void> {
  const statements = [
    s.decidedBy
      ? db
          .prepare("UPDATE scripts SET title = ?, body = ?, notes = ?, status = ?, version = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?")
          .bind(s.title, s.body, s.notes, s.status, s.version, s.decidedBy, s.at, s.at, s.id)
      : db
          .prepare("UPDATE scripts SET title = ?, body = ?, notes = ?, status = ?, version = ?, updated_at = ? WHERE id = ?")
          .bind(s.title, s.body, s.notes, s.status, s.version, s.at, s.id),
  ];
  if (s.newVersion)
    statements.push(
      versionStmt(db, { id: s.newVersion.id, scriptId: s.id, version: s.version, title: s.title, body: s.body, note: s.newVersion.note, at: s.at }, actor),
    );
  await batch(db, statements);
}

export const updateScriptStatus = (db: D1Database, s: { id: string; status: ScriptStatus; decidedBy: string; decidedAt: string | null; at: string }) =>
  run(db, "UPDATE scripts SET status = ?, decided_by = ?, decided_at = ?, updated_at = ? WHERE id = ?", s.status, s.decidedBy, s.decidedAt, s.at, s.id);

export const archiveScriptRow = (db: D1Database, id: string, at: string) => run(db, "UPDATE scripts SET archived_at = ? WHERE id = ?", at, id);

/** A deleted (archived) script, or null when there is none with that id or it is not deleted. */
export const findArchivedScriptRow = (db: D1Database, id: string) => first<ScriptRow>(db, `${SELECT} WHERE s.archived_at IS NOT NULL AND s.id = ?`, id);

/** Brings a deleted script back. */
export const restoreScriptRow = (db: D1Database, id: string, at: string) =>
  run(db, "UPDATE scripts SET archived_at = NULL, updated_at = ? WHERE id = ?", at, id);

// ---- history: status changes, edits at a person's request, deletes and restores ----

export type ScriptEventAction = "status" | "edited" | "deleted" | "restored";

export interface ScriptEventRow {
  action: ScriptEventAction;
  from_status: string;
  to_status: string;
  reason: string;
  actor_kind: string;
  actor_name: string;
  created_at: string;
}

export const insertScriptEvent = (
  db: D1Database,
  e: { id: string; scriptId: string; projectId: string; action: ScriptEventAction; from: string; to: string; reason: string; at: string },
  actor: Actor,
) =>
  run(
    db,
    "INSERT INTO script_events (id, script_id, project_id, action, from_status, to_status, reason, actor_kind, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    e.id,
    e.scriptId,
    e.projectId,
    e.action,
    e.from,
    e.to,
    e.reason,
    actor.kind,
    actor.name,
    e.at,
  );

/** One script's history, oldest first (at most 200 lines). */
export const listScriptEventRows = (db: D1Database, scriptId: string) =>
  all<ScriptEventRow>(
    db,
    "SELECT action, from_status, to_status, reason, actor_kind, actor_name, created_at FROM script_events WHERE script_id = ? ORDER BY created_at ASC, rowid ASC LIMIT 200",
    scriptId,
  );

export const setScriptVoiceover = (db: D1Database, id: string, voiceoverId: string, at: string) =>
  run(db, "UPDATE scripts SET voiceover_id = ?, updated_at = ? WHERE id = ?", voiceoverId, at, id);

/** A video made from the script: it is produced. */
export const setScriptVideo = (db: D1Database, id: string, videoId: string, at: string) =>
  run(db, "UPDATE scripts SET video_id = ?, status = 'produced', updated_at = ? WHERE id = ?", videoId, at, id);

// ---- comments ----

const COMMENT_SELECT = "SELECT c.*, s.title AS script_title FROM script_comments c LEFT JOIN scripts s ON s.id = c.script_id";

/** A project's comments, oldest first (at most 2000), narrowed to one script, the project-wide ones, or the open ones. */
export function listCommentRows(db: D1Database, filter: { projectId: string; scriptId?: string; scope?: "project"; status?: "open" }): Promise<CommentRow[]> {
  const where = ["c.project_id = ?"];
  const binds: string[] = [filter.projectId];
  if (filter.scriptId) {
    where.push("c.script_id = ?");
    binds.push(filter.scriptId);
  }
  if (filter.scope) where.push("c.scope = 'project'");
  if (filter.status) where.push("c.status = 'open'");
  return all<CommentRow>(db, `${COMMENT_SELECT} WHERE ${where.join(" AND ")} ORDER BY c.created_at ASC LIMIT 2000`, ...binds);
}

export const findCommentRow = (db: D1Database, id: string) => first<CommentRow>(db, `${COMMENT_SELECT} WHERE c.id = ?`, id);

/** A new comment; with `sendBackScriptId`, that script goes to "changes" in the same batch. */
export async function insertComment(
  db: D1Database,
  c: { id: string; projectId: string; scriptId: string | null; scope: "script" | "project"; quote: string; body: string; at: string },
  actor: Actor,
  sendBackScriptId: string | null,
): Promise<void> {
  const statements = [
    db
      .prepare(
        "INSERT INTO script_comments (id, project_id, script_id, scope, quote, body, author_kind, author_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(c.id, c.projectId, c.scriptId, c.scope, c.quote, c.body, actor.kind, actor.name, c.at),
  ];
  if (sendBackScriptId) statements.push(db.prepare("UPDATE scripts SET status = 'changes', updated_at = ? WHERE id = ?").bind(c.at, sendBackScriptId));
  await batch(db, statements);
}

export const resolveCommentRow = (db: D1Database, id: string, reply: string, applied: number, by: string, at: string) =>
  run(
    db,
    "UPDATE script_comments SET status = 'resolved', reply = ?, applied_to_project = ?, resolved_by = ?, resolved_at = ? WHERE id = ?",
    reply,
    applied,
    by,
    at,
    id,
  );

export const reopenCommentRow = (db: D1Database, id: string) => run(db, "UPDATE script_comments SET status = 'open', resolved_at = NULL WHERE id = ?", id);

/** Comments are the one thing deleted for real: only their author removes them. */
export const deleteCommentRow = (db: D1Database, id: string) => run(db, "DELETE FROM script_comments WHERE id = ?", id);

// ---- requests ----

const REQUEST_SELECT = "SELECT r.*, (SELECT COUNT(*) FROM scripts s WHERE s.request_id = r.id AND s.archived_at IS NULL) AS written FROM script_requests r";

export const findRequestRow = (db: D1Database, id: string) => first<RequestRow>(db, `${REQUEST_SELECT} WHERE r.id = ?`, id);

/** A project's newest 50 requests, or only the open ones. */
export const listRequestRows = (db: D1Database, projectId: string, openOnly: boolean) =>
  all<RequestRow>(db, `${REQUEST_SELECT} WHERE r.project_id = ? ${openOnly ? "AND r.status = 'open'" : ""} ORDER BY r.created_at DESC LIMIT 50`, projectId);

export const insertRequest = (
  db: D1Database,
  r: { id: string; projectId: string; kind: "write" | "full"; count: number; brief: string; createdByName: string; at: string },
) =>
  run(
    db,
    "INSERT INTO script_requests (id, project_id, kind, count, brief, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    r.id,
    r.projectId,
    r.kind,
    r.count,
    r.brief,
    r.createdByName,
    r.at,
  );

export const closeRequestRow = (db: D1Database, id: string, status: "done" | "cancelled", result: string, at: string) =>
  run(db, "UPDATE script_requests SET status = ?, result = ?, closed_at = ? WHERE id = ?", status, result, at, id);
