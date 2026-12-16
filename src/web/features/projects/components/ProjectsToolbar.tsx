// Search, status filter, "mine only" and sort above the projects list. Every value lives in the URL
// (the page passes them in), so a reload or Back keeps the view.
import type { ProjectStatus } from "../../../../../shared/contracts/projects";
import { SearchInput, Select, Switch, Tabs, Toolbar } from "../../../ui";
import { PROJECT_SORTS, type StatusCounts } from "../project-filter";
import { STATUS_LABEL } from "../labels";

export type StatusFilter = "all" | ProjectStatus;
const FILTERS: StatusFilter[] = ["all", "active", "draft", "paused"];

export interface ProjectsToolbarProps {
  query: string;
  onQuery: (q: string) => void;
  status: StatusFilter;
  onStatus: (s: StatusFilter) => void;
  /** Null while the list loads: the tabs show without numbers. */
  counts: StatusCounts | null;
  mine: boolean;
  onMine: (on: boolean) => void;
  sort: string;
  onSort: (sort: string) => void;
}

export function ProjectsToolbar({ query, onQuery, status, onStatus, counts, mine, onMine, sort, onSort }: ProjectsToolbarProps) {
  return (
    <Toolbar
      end={
        <>
          <Switch label="Mine only" checked={mine} onChange={onMine} className="small" />
          <Select size="sm" className="projects-sort" aria-label="Sort" value={sort} onChange={(e) => onSort(e.target.value)} options={PROJECT_SORTS.map((s) => ({ value: s.value, label: s.label }))} />
        </>
      }
    >
      <SearchInput label="Search projects" placeholder="Search by name, ID, style, owner or language" value={query} onChange={onQuery} />
      <Tabs
        label="Filter by status"
        size="sm"
        value={status}
        onChange={onStatus}
        items={FILTERS.map((s) => ({ id: s, label: s === "all" ? "All" : STATUS_LABEL[s], count: counts ? counts[s] : null }))}
      />
    </Toolbar>
  );
}
