// Script requests: what a person queues for Claude from the Scripts tab ("write 10 scripts",
// "make 5 videos without asking me"), and closing them when done or cancelled.
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { type RequestRow, closeRequestRow, findRequestRow, insertRequest, listRequestRows } from "./scripts.repo";
import { requestCount } from "./scripts.rules";

export async function getRequestRow(env: Env, id: string): Promise<RequestRow> {
  const row = await findRequestRow(env.DB, text(id, 60));
  if (!row) throw fail(404, `No request with the id "${text(id, 60)}".`);
  return row;
}

export async function listRequests(env: Env, projectId: string, openOnly = false): Promise<RequestRow[]> {
  return listRequestRows(env.DB, projectId, openOnly);
}

/** A person asks Claude for scripts (kind write) or for videos straight through (kind full). Logged. */
export async function createRequest(env: Env, input: { projectId: string; fields: Record<string, unknown> }, actor: Actor): Promise<RequestRow> {
  const project = await getProjectRow(env, input.projectId);
  const kind = input.fields.kind === "full" ? "full" : "write";
  const count = requestCount(input.fields.count);
  const id = newId("req");
  await insertRequest(env.DB, { id, projectId: project.id, kind, count, brief: text(input.fields.brief, 3000), createdByName: actor.name, at: now() });
  const row = await getRequestRow(env, id);
  await logActivity(env, actor, {
    action: "created",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Asked Claude for ${row.count} ${row.kind === "full" ? "videos, straight through" : "scripts"}`,
  });
  return row;
}

/** Closes a request with a one-line result. Not logged: callers log what they did. */
export async function closeRequest(env: Env, close: { id: string; status: "done" | "cancelled"; result: string }): Promise<RequestRow> {
  const row = await getRequestRow(env, close.id);
  await closeRequestRow(env.DB, row.id, close.status, text(close.result, 1000), now());
  return getRequestRow(env, row.id);
}

/** A person cancels a request from the Scripts tab. */
export const cancelRequest = (env: Env, id: string, actor: Actor): Promise<RequestRow> =>
  closeRequest(env, { id, status: "cancelled", result: `Cancelled by ${actor.name}` });

/** close_script_request: closes an open request with its result and logs it; `closed` is null when it was already closed. */
export async function closeOpenRequest(
  env: Env,
  close: { id: string; status: "done" | "cancelled"; result: unknown },
  actor: Actor,
): Promise<{ row: RequestRow; closed: RequestRow | null }> {
  const row = await getRequestRow(env, close.id);
  if (row.status !== "open") return { row, closed: null };
  const closed = await closeRequest(env, { id: row.id, status: close.status, result: text(close.result, 1000) });
  await logActivity(env, actor, {
    action: "saved",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Closed a request for ${row.count} ${row.kind === "full" ? "videos" : "scripts"}: ${text(close.result, 120)}`,
  });
  return { row, closed };
}
