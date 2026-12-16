// The projects list's search, status filter, "mine only" and sort, as one pure function so the
// list page stays thin and the rules are tested.
import type { ProjectListItem, ProjectStatus } from "../../../../shared/contracts/projects";
import { matchesQuery } from "../../lib/format";
import { languageLabel } from "./labels";
import { STATUS_ORDER } from "./labels";

export const PROJECT_SORTS = [
  { value: "updated", label: "Recently updated" },
  { value: "name", label: "Name, A to Z" },
  { value: "status", label: "Status" },
] as const;

export interface ProjectFilter {
  query: string;
  status: "all" | ProjectStatus;
  mineOf: string | null;
  sort: string;
}

export type StatusCounts = Record<"all" | ProjectStatus, number>;

export function countByStatus(list: ProjectListItem[]): StatusCounts {
  const c: StatusCounts = { all: list.length, active: 0, draft: 0, paused: 0 };
  for (const p of list) c[p.status] += 1;
  return c;
}

const haystack = (p: ProjectListItem) => `${p.name} ${p.slug} ${p.id} ${p.description} ${p.styleName ?? ""} ${p.ownerName ?? ""} ${languageLabel(p.language)}`;

export function filterProjects(list: ProjectListItem[], f: ProjectFilter): ProjectListItem[] {
  const shown = list.filter((p) => (f.status === "all" || p.status === f.status) && (!f.mineOf || p.ownerId === f.mineOf) && matchesQuery(haystack(p), f.query));
  if (f.sort === "name") return shown.sort((x, y) => x.name.localeCompare(y.name));
  if (f.sort === "status") return shown.sort((x, y) => STATUS_ORDER[x.status] - STATUS_ORDER[y.status] || x.name.localeCompare(y.name));
  return shown.sort((x, y) => y.updatedAt.localeCompare(x.updatedAt));
}
