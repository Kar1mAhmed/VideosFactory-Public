// The projects feature's public surface: its pages, the project list and saving a project for the
// features that show or edit part of one, the language labels, and the draft hook every form that
// edits server data uses (useServerDraft, to move to lib/hooks). Everything else in features/projects
// is private to it.
import { lazyModule } from "../../lib/lazy";

export const projectsPageModule = lazyModule(() => import("./pages/ProjectsPage"));
export const projectPagesModule = lazyModule(() => import("./pages"));

export { PROJECTS_KEY, getProject, listProjects, projectKey, updateProject } from "./api";
export { languageLabel } from "./labels";
