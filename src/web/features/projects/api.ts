// The projects feature's calls: the project list, one project, its settings, history, style copy
// and production brief. The only place a projects URL is written. Query keys are the API paths.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { BriefView } from "../../../../shared/contracts/brief";
import type { ProjectCreateInput, ProjectDetailView, ProjectHistoryResponse, ProjectListResponse, ProjectResponse, ProjectSavedView, ProjectUpdateInput } from "../../../../shared/contracts/projects";
import { request } from "../../lib/http";

export const PROJECTS_KEY = "/projects";
export const projectKey = (id: string) => `/projects/${id}`;
export const projectHistoryKey = (id: string) => `/projects/${id}/history`;
export const projectBriefKey = (id: string) => `/projects/${id}/brief`;

export const listProjects = () => request<ProjectListResponse>("GET", PROJECTS_KEY).then((r) => r.projects);
export const getProject = (id: string) => request<ProjectDetailView>("GET", projectKey(id));
export const createProject = (input: ProjectCreateInput) => request<ProjectResponse>("POST", PROJECTS_KEY, input).then((r) => r.project);
export const updateProject = (id: string, input: ProjectUpdateInput) => request<ProjectSavedView>("PATCH", projectKey(id), input);
export const archiveProject = (id: string) => request<OkResponse>("DELETE", projectKey(id));

export const listProjectHistory = (id: string) => request<ProjectHistoryResponse>("GET", projectHistoryKey(id)).then((r) => r.history);
export const restoreProject = (id: string, historyId: string) => request<ProjectSavedView>("POST", `/projects/${id}/restore`, { historyId });

/** Moves the project onto a fresh copy of a library style. */
export const setProjectStyle = (id: string, styleId: string) => request<ProjectResponse>("POST", `/projects/${id}/style`, { styleId }).then((r) => r.project);

export const getProjectBrief = (id: string) => request<BriefView>("GET", projectBriefKey(id)).then((r) => r.brief);


