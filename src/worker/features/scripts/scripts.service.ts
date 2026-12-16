// Scripts: written by a Claude session. They arrive approved, ready to produce, unless the
// project's setting requireScriptApproval asks a person to review each one before any voice or
// video is made. Each script keeps every version of its text, and carries
// the comments made on it (comments.service.ts). Comments can also be about
// the project's writing in general (scope "project"); Claude turns those into rules in
// the project's instructions and resolves them. A person decides a script's status in the
// dashboard; a Claude session changes it, edits a script outside a revision, deletes or restores
// one only when a person asks it to, and every such change is kept in script_events with who and why.

import { SCRIPT_STATUSES } from "../../../../shared/contracts/scripts";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { findProject, getProjectRow, settingsOf } from "../projects";
import { closeRequest, getRequestRow } from "./requests.service";
import {
  type RequestRow,
  type ScriptRow,
  type ScriptEventAction,
  type ScriptEventRow,
  type ScriptVersionRow,
  archiveScriptRow,
  countScriptsInReview,
  findArchivedScriptRow,
  findScriptRow,
  insertScriptEvent,
  insertScripts,
  listScriptEventRows,
  listScriptRows,
  listScriptVersionRows,
  restoreScriptRow,
  setScriptVideo,
  setScriptVoiceover,
  updateScriptStatus,
  updateScriptText,
} from "./scripts.repo";
import {
  AUTO_NO_APPROVAL,
  actionReason,
  isScriptStatus,
  newScriptRows,
  notProducibleReason,
  scriptBody,
  statusAfterEdit,
  statusChangeRefusal,
} from "./scripts.rules";

export type { ScriptRow } from "./scripts.repo";

export const listScripts = (env: Env, projectId: string, status?: string): Promise<ScriptRow[]> =>
  listScriptRows(env.DB, projectId, isScriptStatus(status) ? status : undefined);

export async function getScriptRow(env: Env, id: string): Promise<ScriptRow> {
  const key = text(id, 60);
  const row = await findScriptRow(env.DB, key);
  if (!row) throw fail(404, `No script with the id "${key}". Use list_scripts or get_script_work to find it.`);
  return row;
}

export const listVersions = (env: Env, scriptId: string): Promise<ScriptVersionRow[]> => listScriptVersionRows(env.DB, scriptId);

/** A script's history beyond its text: status changes, edits at a person's request, deletes and restores. */
export const listEvents = (env: Env, scriptId: string): Promise<ScriptEventRow[]> => listScriptEventRows(env.DB, scriptId);

const recordEvent = (env: Env, row: ScriptRow, e: { action: ScriptEventAction; to?: string; reason: string }, actor: Actor) =>
  insertScriptEvent(
    env.DB,
    { id: newId("sev"), scriptId: row.id, projectId: row.project_id, action: e.action, from: row.status, to: e.to ?? row.status, reason: e.reason, at: now() },
    actor,
  );

/** " (asked: …)" after an activity line, when a reason was given. */
const asked = (reason: string) => (reason ? ` (asked: ${reason.slice(0, 120)})` : "");

// ---------------- writing ----------------

/**
 * add_scripts: save the scripts (of a write or full request when one is named), close a write
 * request once enough are in, and log it. `request` is the request as it stood after the scripts
 * were saved; `requestClosed` says this call closed it.
 */
export async function addScripts(
  env: Env,
  input: { project: unknown; items: unknown; requestId?: string },
  actor: Actor,
): Promise<{ project: { id: string; name: string }; scripts: ScriptRow[]; request: RequestRow | null; requestClosed: boolean }> {
  const named = await findProject(env, input.project);
  const items = Array.isArray(input.items) ? input.items : [];
  const project = await getProjectRow(env, named.id);
  if (!items.length) throw fail(400, "Send at least one script.");
  let request: RequestRow | null = null;
  if (input.requestId) {
    request = await getRequestRow(env, input.requestId);
    if (request.project_id !== project.id) throw fail(400, "That request belongs to another project.");
    if (request.status !== "open") throw fail(409, "That request is already closed.");
  }
  const rows = newScriptRows(items, project.id, request, now(), settingsOf(project).requireScriptApproval);
  await insertScripts(env.DB, rows, actor);
  const scripts = await Promise.all(rows.map((r) => getScriptRow(env, r.id)));
  if (request) request = await getRequestRow(env, request.id);
  let requestClosed = false;
  if (request && request.kind === "write" && (request.written ?? 0) >= request.count) {
    await closeRequest(env, { id: request.id, status: "done", result: `${request.written} scripts written` });
    requestClosed = true;
  }
  await logActivity(env, actor, {
    action: "created",
    entityType: "script",
    projectId: named.id,
    summary: `Wrote ${scripts.length} script${scripts.length === 1 ? "" : "s"} for ${named.name}`,
  });
  return { project: named, scripts, request, requestClosed };
}

/**
 * A new version of the text. A produced script cannot change. With `keepStatus` (an edit a person
 * asked for) the status stays, whoever saves it. Not logged: callers log what they did.
 */
export async function saveScriptVersion(
  env: Env,
  input: { id: string; changes: Record<string, unknown>; keepStatus?: boolean },
  actor: Actor,
): Promise<ScriptRow> {
  const row = await getScriptRow(env, input.id);
  const changes = input.changes;
  if (row.status === "produced") throw fail(409, "A video was already made from this script. Write a new script instead of changing this one.");
  const title = changes.title !== undefined ? text(changes.title, 140) : row.title;
  if (!title) throw fail(400, "A script needs a title.");
  const next = changes.body !== undefined ? scriptBody(changes.body) : row.body;
  if (!next) throw fail(400, "A script cannot be empty.");
  const notes = changes.notes !== undefined ? text(changes.notes, 2000) : row.notes;
  const textChanged = next !== row.body || title !== row.title;
  if (!textChanged && notes === row.notes) return row;
  const version = textChanged ? row.version + 1 : row.version;
  const newVersion = textChanged ? { id: newId("sv"), note: text(changes.note, 300) || (actor.kind === "claude" ? "Revised" : "Edited") } : null;
  const requireApproval = settingsOf(await getProjectRow(env, row.project_id)).requireScriptApproval;
  const status = input.keepStatus ? row.status : statusAfterEdit(row.status, actor.kind, textChanged, requireApproval);
  const decidedBy = status === "approved" && row.status !== "approved" ? AUTO_NO_APPROVAL : undefined;
  await updateScriptText(env.DB, { id: row.id, title, body: next, notes, status, version, newVersion, decidedBy, at: now() }, actor);
  return getScriptRow(env, row.id);
}

/** A person's edit in the dashboard, logged when it made a new version. The script is read before the body: an unknown id is a 404 whatever the body. */
export async function editScript(env: Env, input: { id: string; changes: () => Promise<Record<string, unknown>> }, actor: Actor): Promise<ScriptRow> {
  const before = await getScriptRow(env, input.id);
  const row = await saveScriptVersion(env, { id: before.id, changes: await input.changes() }, actor);
  if (row.version !== before.version)
    await logActivity(env, actor, {
      action: "saved",
      entityType: "script",
      entityId: row.id,
      projectId: row.project_id,
      summary: `Edited the script ${row.title} (v${row.version})`,
    });
  return row;
}

/**
 * edit_script: an edit a person asked a Claude session for, whatever the script's status (except
 * produced). The status stays as it is; a new title or text is a new version. Logged, with the
 * person's request kept in the script's history.
 */
export async function editScriptOnRequest(
  env: Env,
  input: { id: string; changes: Record<string, unknown>; reason: unknown },
  actor: Actor,
): Promise<{ row: ScriptRow; changed: boolean }> {
  const reason = actionReason(input.reason, actor.kind);
  const before = await getScriptRow(env, input.id);
  const row = await saveScriptVersion(env, { id: before.id, changes: input.changes, keepStatus: true }, actor);
  const changed = row.version !== before.version || row.notes !== before.notes;
  if (!changed) return { row, changed };
  await recordEvent(env, row, { action: "edited", reason }, actor);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Edited the script ${row.title} (v${row.version})${asked(reason)}`,
  });
  return { row, changed };
}

/**
 * A change of status: a person's decision in the dashboard, or a Claude session's when a person
 * asked it to (their request is the `reason`). "produced" follows the videos (statusChangeRefusal).
 * Logged and kept in the script's history.
 */
export async function setScriptStatus(env: Env, input: { id: string; status: unknown; reason?: unknown }, actor: Actor): Promise<ScriptRow> {
  const status = input.status;
  if (!isScriptStatus(status)) throw fail(400, `Status must be one of: ${SCRIPT_STATUSES.join(", ")}.`);
  const reason = actionReason(input.reason, actor.kind);
  const before = await getScriptRow(env, input.id);
  if (before.status === status) return before;
  const refusal = statusChangeRefusal(before, status);
  if (refusal) throw fail(409, refusal);
  const decided = status === "approved" || status === "rejected";
  await updateScriptStatus(env.DB, { id: before.id, status, decidedBy: decided ? actor.name : "", decidedAt: decided ? now() : null, at: now() });
  await recordEvent(env, before, { action: "status", to: status, reason }, actor);
  const row = await getScriptRow(env, before.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Marked the script ${row.title} as ${row.status}${asked(reason)}`,
  });
  return row;
}

/** Deletes a script, recoverably (restoreScript brings it back). A Claude session needs the person's request as `reason`. Logged. */
export async function archiveScript(env: Env, input: { id: string; reason?: unknown }, actor: Actor): Promise<ScriptRow> {
  const reason = actionReason(input.reason, actor.kind);
  const row = await getScriptRow(env, input.id);
  await archiveScriptRow(env.DB, row.id, now());
  await recordEvent(env, row, { action: "deleted", reason }, actor);
  await logActivity(env, actor, {
    action: "removed",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the script ${row.title}${asked(reason)}`,
  });
  return row;
}

/** Brings a deleted script back, with the status it had. A Claude session needs the person's request as `reason`. Logged. */
export async function restoreScript(env: Env, input: { id: string; reason?: unknown }, actor: Actor): Promise<ScriptRow> {
  const reason = actionReason(input.reason, actor.kind);
  const key = text(input.id, 60);
  const gone = await findArchivedScriptRow(env.DB, key);
  if (!gone) {
    if (await findScriptRow(env.DB, key)) throw fail(409, `The script \`${key}\` is not deleted.`);
    throw fail(404, `No deleted script with the id "${key}".`);
  }
  await restoreScriptRow(env.DB, gone.id, now());
  await recordEvent(env, gone, { action: "restored", reason }, actor);
  const row = await getScriptRow(env, gone.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Restored the script ${row.title}${asked(reason)}`,
  });
  return row;
}

/** Called when a voiceover or video is registered with a script id. */
export async function linkProduction(env: Env, link: { scriptId: string; kind: "voiceover" | "video"; mediaId: string; projectId: string }): Promise<void> {
  const row = await getScriptRow(env, link.scriptId);
  if (row.project_id !== link.projectId) throw fail(400, "That script belongs to another project.");
  if (link.kind === "voiceover") await setScriptVoiceover(env.DB, row.id, link.mediaId, now());
  else await setScriptVideo(env.DB, row.id, link.mediaId, now());
}

/** Before a voiceover or video is made from a script, the script must be approved (or already produced, for a remake). */
export async function assertProducible(env: Env, scriptId: string): Promise<ScriptRow> {
  const row = await getScriptRow(env, scriptId);
  const reason = notProducibleReason(row);
  if (reason) throw fail(409, reason);
  return row;
}

/** How many of the project's scripts wait for a person's review. */
export const countScriptsToReview = (env: Env, projectId: string): Promise<number> => countScriptsInReview(env.DB, projectId);
