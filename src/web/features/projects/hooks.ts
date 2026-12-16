// The projects feature's data hooks and cache updates. A saved project is written into every
// cached copy (its page and the list), so going back to the list shows the change at once.
import type { ProjectDetailView, ProjectListItem, ProjectSetup, ProjectStatus, ProjectView } from "../../../../shared/contracts/projects";
import { fetchQuery, getQueryData, invalidate, optimisticUpdate, setQueryData, useQuery } from "../../lib/query";
import { useIsCreator } from "../auth";
import { TEAM_KEY, listTeam } from "../team";
import { PROJECTS_KEY, getProject, listProjects, projectBriefKey, projectHistoryKey, projectKey, updateProject } from "./api";

export const useProjects = () => useQuery(PROJECTS_KEY, listProjects);
export const useProject = (id: string) => useQuery(projectKey(id), () => getProject(id));
/** The team, for the Owner select; kept a minute, people rarely change. Not loaded for a creator, whose projects are always theirs. */
export function usePeople() {
  const creator = useIsCreator();
  return useQuery(creator ? null : TEAM_KEY, listTeam, { staleTime: 60_000 });
}

/** Puts a saved project into the list, if the list is cached. */
function mergeIntoList(project: ProjectView) {
  if (!getQueryData<ProjectListItem[]>(PROJECTS_KEY)) return;
  setQueryData<ProjectListItem[]>(PROJECTS_KEY, (list = []) => list.map((p) => (p.id === project.id ? { ...p, ...project } : p)));
}

/**
 * Writes a saved project into the page under `key` and into the list. Without `setup` (a tab that
 * only returns the project), the page refetches behind it so the setup bar stays right.
 */
export function storeProject(key: string, project: ProjectView, setup?: ProjectSetup) {
  setQueryData<ProjectDetailView | undefined>(key, (old) => (old ? { ...old, project, setup: setup ?? old.setup } : old));
  mergeIntoList(project);
  // The history and the brief change with every save.
  void invalidate(projectHistoryKey(project.id));
  void invalidate(projectBriefKey(project.id));
  if (!setup) refreshProject(key, project.id);
}

/** Refetches one project page (setup bar, review count) without the lists under its path. */
export function refreshProject(key: string, id: string) {
  fetchQuery(key, () => getProject(id)).catch(() => {});
}

/** Drops an archived project from the cached list. */
export function forgetProject(id: string) {
  if (!getQueryData<ProjectListItem[]>(PROJECTS_KEY)) return;
  setQueryData<ProjectListItem[]>(PROJECTS_KEY, (list = []) => list.filter((p) => p.id !== id));
}

/** One-click status change: shown at once, rolled back (and the error rethrown) if it fails. */
export async function changeProjectStatus(key: string, project: ProjectView, status: ProjectStatus) {
  const saved = await optimisticUpdate<ProjectDetailView | undefined, Awaited<ReturnType<typeof updateProject>>>(
    key,
    (old) => (old ? { ...old, project: { ...old.project, status } } : old),
    () => updateProject(project.id, { status }),
    // Only the status goes back: an edit saved meanwhile (a name, a setting) stays.
    (cur) => (cur && cur.project.status === status ? { ...cur, project: { ...cur.project, status: project.status } } : cur),
  );
  storeProject(key, saved.project, saved.setup);
  return saved;
}
