// What the scripts API sends and receives: scripts written by Claude and reviewed by a person,
// their versions, the comments on them and the requests a person queues for Claude. Pure
// types and constants; the Worker builds these in features/scripts/scripts.view.ts.

export const SCRIPT_STATUSES = ["review", "changes", "approved", "produced", "rejected"] as const;
export type ScriptStatus = (typeof SCRIPT_STATUSES)[number];

/** script: about one script. project: about the project's writing in general. */
export const COMMENT_SCOPES = ["script", "project"] as const;
export type CommentScope = (typeof COMMENT_SCOPES)[number];

export const COMMENT_STATUSES = ["open", "resolved"] as const;
export type CommentStatus = (typeof COMMENT_STATUSES)[number];

/** write: scripts for review. full: videos straight through, approved in advance. */
export const REQUEST_KINDS = ["write", "full"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

export const REQUEST_STATUSES = ["open", "done", "cancelled"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface ScriptView {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  body: string;
  notes: string;
  status: ScriptStatus;
  version: number;
  words: number;
  requestId: string | null;
  voiceover: { id: string; title: string; hasFile: boolean } | null;
  video: { id: string; title: string; status: string } | null;
  decidedBy: string;
  decidedAt: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  openComments: number;
  comments: number;
}

export interface CommentView {
  id: string;
  projectId: string;
  scriptId: string | null;
  scriptTitle: string | null;
  scope: CommentScope;
  quote: string;
  body: string;
  status: CommentStatus;
  reply: string;
  appliedToProject: boolean;
  authorKind: string;
  authorName: string;
  resolvedBy: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface RequestView {
  id: string;
  projectId: string;
  kind: RequestKind;
  count: number;
  brief: string;
  status: RequestStatus;
  result: string;
  createdByName: string;
  createdAt: string;
  closedAt: string | null;
  /** Scripts written for it so far. */
  written: number;
}

/** One saved version of a script's text, newest first (GET /api/scripts/:id/versions). */
export interface ScriptVersionView {
  version: number;
  title: string;
  body: string;
  note: string;
  byKind: string;
  byName: string;
  at: string;
}

/** GET /api/projects/:id/scripts: everything the Scripts tab shows. */
export interface ScriptsTabView {
  scripts: ScriptView[];
  comments: CommentView[];
  requests: RequestView[];
}

/** PATCH /api/scripts/:id. Only what is sent changes; a new title or text makes a new version. */
export interface ScriptEditInput {
  title?: string;
  body?: string;
  notes?: string;
  note?: string;
}

/** POST /api/scripts/:id/status */
export interface ScriptStatusInput {
  status: ScriptStatus;
}

/** POST /api/projects/:id/comments. Without a script id the comment is about the project's writing. */
export interface CommentInput {
  scriptId?: string;
  scope?: CommentScope;
  quote?: string;
  body: string;
}

/** POST /api/projects/:id/script-requests */
export interface ScriptRequestInput {
  kind?: RequestKind;
  count: number;
  brief?: string;
}

/** GET /api/scripts/:id/versions */
export interface ScriptVersionsView {
  versions: ScriptVersionView[];
}

/** PATCH /api/scripts/:id and POST /api/scripts/:id/status */
export interface ScriptSavedView {
  script: ScriptView;
}

/** POST /api/projects/:id/comments, POST /api/comments/:id/resolve and /reopen */
export interface CommentSavedView {
  comment: CommentView;
}

/** POST /api/projects/:id/script-requests and POST /api/script-requests/:id/cancel */
export interface RequestSavedView {
  request: RequestView;
}
