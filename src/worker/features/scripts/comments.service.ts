// Comments on scripts: a person comments on a script (which sends it back for changes) or on
// the project's writing in general; Claude resolves them with a reply, and may say the lesson
// went into the project's rules.
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { type CommentRow, deleteCommentRow, findCommentRow, insertComment, listCommentRows, reopenCommentRow, resolveCommentRow } from "./scripts.repo";
import { scriptBody } from "./scripts.rules";
import { getScriptRow } from "./scripts.service";

export async function listComments(env: Env, filter: { projectId: string; scriptId?: string; scope?: "project"; status?: "open" }): Promise<CommentRow[]> {
  return listCommentRows(env.DB, filter);
}

async function getCommentRow(env: Env, id: string): Promise<CommentRow> {
  const row = await findCommentRow(env.DB, text(id, 60));
  if (!row) throw fail(404, `No comment with the id "${text(id, 60)}".`);
  return row;
}

/** A comment on a script, or on the project's writing when no script is named. Logged. */
export async function addComment(
  env: Env,
  input: { projectId: string; scriptId?: string | null; scope?: unknown; quote?: unknown; body: unknown },
  actor: Actor,
): Promise<CommentRow> {
  const project = await getProjectRow(env, input.projectId);
  const script = input.scriptId ? await getScriptRow(env, input.scriptId) : null;
  if (script && script.project_id !== project.id) throw fail(400, "That script belongs to another project.");
  const scope = input.scope === "project" || !script ? "project" : "script";
  const body = scriptBody(input.body).slice(0, 4000);
  if (!body) throw fail(400, "Write the comment first.");
  const id = newId("cmt");
  // A person's comment on a script waiting for review means: change it.
  const sendBack = script && actor.kind === "user" && script.status === "review" ? script.id : null;
  await insertComment(
    env.DB,
    { id, projectId: project.id, scriptId: script?.id ?? null, scope, quote: text(input.quote, 600), body, at: now() },
    actor,
    sendBack,
  );
  const row = await getCommentRow(env, id);
  await logActivity(env, actor, {
    action: "note",
    entityType: "script",
    entityId: row.script_id,
    projectId: row.project_id,
    summary: row.script_id ? `Commented on the script ${row.script_title ?? ""}` : "Left a note on how scripts are written",
  });
  return row;
}

export async function resolveComment(env: Env, input: { id: string; reply?: unknown; appliedToProject?: unknown }, actor: Actor): Promise<CommentRow> {
  const row = await getCommentRow(env, input.id);
  await resolveCommentRow(
    env.DB,
    row.id,
    input.reply !== undefined ? text(input.reply, 2000) : row.reply,
    input.appliedToProject ? 1 : row.applied_to_project,
    actor.name,
    now(),
  );
  return getCommentRow(env, row.id);
}

/**
 * Resolve several comments with their replies. With `scriptId` (a revision), an empty list is
 * fine and a comment on another script is refused. Returns the ids resolved and whether each
 * lesson went into the project's rules.
 */
export async function resolveComments(env: Env, input: { list: unknown; scriptId?: string }, actor: Actor): Promise<{ id: string; applied: boolean }[]> {
  const { scriptId } = input;
  // An item that is not an object reads as {} and is refused like a comment without its id.
  const items = (Array.isArray(input.list) ? input.list : []).map((v: unknown): Record<string, unknown> => (v && typeof v === "object" ? { ...v } : {}));
  if (!items.length && !scriptId) throw fail(400, "Name at least one comment.");
  const done: { id: string; applied: boolean }[] = [];
  for (const item of items) {
    const id = text(item.comment, 60);
    const row = await getCommentRow(env, id);
    if (scriptId && row.script_id && row.script_id !== scriptId) throw fail(400, `Comment \`${id}\` is on another script.`);
    await resolveComment(env, { id, reply: item.reply, appliedToProject: item.applied_to_project === true }, actor);
    done.push({ id, applied: item.applied_to_project === true });
  }
  return done;
}

export async function reopenComment(env: Env, id: string): Promise<CommentRow> {
  const row = await getCommentRow(env, id);
  await reopenCommentRow(env.DB, row.id);
  return getCommentRow(env, row.id);
}

/** Only the person who wrote a comment deletes it. */
export async function deleteComment(env: Env, id: string, actor: Actor): Promise<CommentRow> {
  const row = await getCommentRow(env, id);
  if (row.author_name !== actor.name) throw fail(403, "Only the person who wrote a comment can delete it.");
  await deleteCommentRow(env.DB, row.id);
  return row;
}
