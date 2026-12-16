// The scripts feature's calls: a project's scripts with their comments and requests, a script's
// versions, editing and deciding, comments, and requests for Claude. The only place a scripts URL
// is written. Query keys are the API paths.
import type { OkResponse } from "../../../../shared/contracts/common";
import type {
  CommentInput,
  CommentSavedView,
  RequestSavedView,
  ScriptEditInput,
  ScriptRequestInput,
  ScriptSavedView,
  ScriptsTabView,
  ScriptStatus,
  ScriptVersionsView,
} from "../../../../shared/contracts/scripts";
import { request } from "../../lib/http";

export const scriptsKey = (projectId: string) => `/projects/${projectId}/scripts`;
/** A script's versions, per version of the script (a revision makes a new list). */
export const scriptVersionsKey = (id: string, version: number) => `/scripts/${id}/versions#v${version}`;

export const getScriptsTab = (projectId: string) => request<ScriptsTabView>("GET", scriptsKey(projectId));
export const listScriptVersions = (id: string) => request<ScriptVersionsView>("GET", `/scripts/${id}/versions`).then((r) => r.versions);

export const editScript = (id: string, input: ScriptEditInput) => request<ScriptSavedView>("PATCH", `/scripts/${id}`, input).then((r) => r.script);
/** Deletes a script (recoverable: a Claude session brings it back with restore_script). */
export const deleteScript = (id: string) => request<OkResponse>("DELETE", `/scripts/${id}`);
export const setScriptStatus = (id: string, status: ScriptStatus) =>
  request<ScriptSavedView>("POST", `/scripts/${id}/status`, { status }).then((r) => r.script);

export const addComment = (projectId: string, input: CommentInput) =>
  request<CommentSavedView>("POST", `/projects/${projectId}/comments`, input).then((r) => r.comment);
export const resolveComment = (id: string) => request<CommentSavedView>("POST", `/comments/${id}/resolve`).then((r) => r.comment);
export const reopenComment = (id: string) => request<CommentSavedView>("POST", `/comments/${id}/reopen`).then((r) => r.comment);
export const deleteComment = (id: string) => request<OkResponse>("DELETE", `/comments/${id}`);

export const createScriptRequest = (projectId: string, input: ScriptRequestInput) =>
  request<RequestSavedView>("POST", `/projects/${projectId}/script-requests`, input).then((r) => r.request);
export const cancelScriptRequest = (id: string) => request<RequestSavedView>("POST", `/script-requests/${id}/cancel`).then((r) => r.request);
