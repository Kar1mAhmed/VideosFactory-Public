// Script, comment, request and version rows as the API sends them (types in shared/contracts/scripts.ts).
import type { CommentView, RequestView, ScriptVersionView, ScriptView, ScriptsTabView } from "../../../../shared/contracts/scripts";
import { wordCount } from "../../platform/format";
import type { CommentRow, RequestRow, ScriptRow, ScriptVersionRow } from "./scripts.repo";
import type { ScriptWork } from "./work.service";

export const scriptView = (r: ScriptRow): ScriptView => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project_name ?? "",
  title: r.title,
  body: r.body,
  notes: r.notes,
  status: r.status,
  version: r.version,
  words: wordCount(r.body),
  requestId: r.request_id,
  voiceover: r.voiceover_id ? { id: r.voiceover_id, title: r.voiceover_title ?? "", hasFile: Boolean(r.voiceover_has_file) } : null,
  video: r.video_id ? { id: r.video_id, title: r.video_title ?? "", status: r.video_status ?? "" } : null,
  decidedBy: r.decided_by,
  decidedAt: r.decided_at,
  createdByName: r.created_by_name ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  openComments: r.open_comments ?? 0,
  comments: r.all_comments ?? 0,
});

export const commentView = (r: CommentRow): CommentView => ({
  id: r.id,
  projectId: r.project_id,
  scriptId: r.script_id,
  scriptTitle: r.script_title ?? null,
  scope: r.scope,
  quote: r.quote,
  body: r.body,
  status: r.status,
  reply: r.reply,
  appliedToProject: Boolean(r.applied_to_project),
  authorKind: r.author_kind,
  authorName: r.author_name,
  resolvedBy: r.resolved_by,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
});

export const requestView = (r: RequestRow): RequestView => ({
  id: r.id,
  projectId: r.project_id,
  kind: r.kind,
  count: r.count,
  brief: r.brief,
  status: r.status,
  result: r.result,
  createdByName: r.created_by_name,
  createdAt: r.created_at,
  closedAt: r.closed_at,
  written: r.written ?? 0,
});

export const scriptVersionView = (v: ScriptVersionRow): ScriptVersionView => ({
  version: v.version,
  title: v.title,
  body: v.body,
  note: v.note,
  byKind: v.actor_kind,
  byName: v.actor_name,
  at: v.created_at,
});

/** GET /api/projects/:id/scripts: the Scripts tab. */
export const scriptsTabView = (t: { scripts: ScriptRow[]; comments: CommentRow[]; requests: RequestRow[] }): ScriptsTabView => ({
  scripts: t.scripts.map(scriptView),
  comments: t.comments.map(commentView),
  requests: t.requests.map(requestView),
});

/** The script work of a project with its scripts, comments and requests as views (what get_script_work writes out). */
export interface ScriptWorkView extends Omit<ScriptWork, "scripts" | "open" | "requests" | "general" | "toRevise" | "toProduce" | "waiting"> {
  scripts: ScriptView[];
  open: CommentView[];
  requests: RequestView[];
  general: CommentView[];
  toRevise: ScriptView[];
  toProduce: ScriptView[];
  waiting: ScriptView[];
}

export const scriptWorkView = (w: ScriptWork): ScriptWorkView => ({
  ...w,
  scripts: w.scripts.map(scriptView),
  open: w.open.map(commentView),
  requests: w.requests.map(requestView),
  general: w.general.map(commentView),
  toRevise: w.toRevise.map(scriptView),
  toProduce: w.toProduce.map(scriptView),
  waiting: w.waiting.map(scriptView),
});
