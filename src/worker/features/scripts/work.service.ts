// What a Claude session reads and does in the script stage: the work waiting on a project
// (requests, open comments, scripts to revise and to produce), one script with its whole
// thread, and a revision that resolves the comments it answers.
import type { Actor, Env } from "../../platform/env";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { type ProjectRow, type ProjectSettings, findProject, getProjectRow, settingsOf } from "../projects";
import { listComments, resolveComments } from "./comments.service";
import { listRequests } from "./requests.service";
import type { CommentRow, RequestRow, ScriptEventRow, ScriptVersionRow } from "./scripts.repo";
import { type ScriptRow, getScriptRow, listEvents, listScripts, listVersions, saveScriptVersion } from "./scripts.service";

export interface ScriptWork {
  project: ProjectRow;
  settings: ProjectSettings;
  scripts: ScriptRow[];
  /** Every open comment of the project. */
  open: CommentRow[];
  /** Open requests only. */
  requests: RequestRow[];
  /** Open comments not on a script: notes on the writing in general. */
  general: CommentRow[];
  /** Scripts a person asked to change, or with open comments, that can still change. */
  toRevise: ScriptRow[];
  /** Approved and not waiting on a comment. */
  toProduce: ScriptRow[];
  /** In review with no comment yet. */
  waiting: ScriptRow[];
}

/** The script work on a project, sorted into what to do first. */
export async function scriptWork(env: Env, projectRef: unknown): Promise<ScriptWork> {
  const project = await findProject(env, projectRef);
  const [scripts, open, requests] = await Promise.all([
    listScripts(env, project.id),
    listComments(env, { projectId: project.id, status: "open" }),
    listRequests(env, project.id, true),
  ]);
  const byScript = (id: string) => open.filter((c) => c.script_id === id);
  return {
    project,
    settings: settingsOf(project),
    scripts,
    open,
    requests,
    general: open.filter((c) => !c.script_id),
    toRevise: scripts.filter((s) => s.status === "changes" || (s.status !== "produced" && s.status !== "rejected" && byScript(s.id).length)),
    toProduce: scripts.filter((s) => s.status === "approved" && !byScript(s.id).length),
    waiting: scripts.filter((s) => s.status === "review" && !byScript(s.id).length),
  };
}

/** One script with all its comments, its earlier versions and its history (status changes, edits on request, deletes, restores). */
export async function getScriptDetail(
  env: Env,
  id: string,
): Promise<{ script: ScriptRow; comments: CommentRow[]; versions: ScriptVersionRow[]; events: ScriptEventRow[] }> {
  const script = await getScriptRow(env, id);
  const [comments, versions, events] = await Promise.all([
    listComments(env, { projectId: script.project_id, scriptId: script.id }),
    listVersions(env, script.id),
    listEvents(env, script.id),
  ]);
  return { script, comments, versions, events };
}

/** revise_script: a new version, the comments it answers resolved, logged; with the count of comments still open on it. */
export async function reviseScript(
  env: Env,
  input: { id: string; title?: unknown; body?: unknown; notes?: unknown; note?: unknown; resolve?: unknown },
  actor: Actor,
): Promise<{ row: ScriptRow; resolved: { id: string; applied: boolean }[]; stillOpen: number }> {
  const before = await getScriptRow(env, input.id);
  const row = await saveScriptVersion(env, { id: before.id, changes: { title: input.title, body: input.body, notes: input.notes, note: input.note } }, actor);
  const resolved = await resolveComments(env, { list: input.resolve, scriptId: before.id }, actor);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "script",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Revised the script ${row.title} (v${row.version}): ${text(input.note, 120)}`,
  });
  const stillOpen = (await listComments(env, { projectId: row.project_id, scriptId: row.id, status: "open" })).length;
  return { row, resolved, stillOpen };
}

/** Everything the Scripts tab shows, in one call: the scripts, every comment and every request of the project. */
export async function scriptsTab(env: Env, projectId: string): Promise<{ scripts: ScriptRow[]; comments: CommentRow[]; requests: RequestRow[] }> {
  const project = await getProjectRow(env, projectId);
  const [scripts, comments, requests] = await Promise.all([
    listScripts(env, project.id),
    listComments(env, { projectId: project.id }),
    listRequests(env, project.id),
  ]);
  return { scripts, comments, requests };
}
