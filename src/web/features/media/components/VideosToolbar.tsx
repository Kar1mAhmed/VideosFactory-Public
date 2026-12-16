// Search, status, project, "where posted" and "Mine only" above the video list. Every value lives in the URL.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { PLATFORMS, PLATFORM_LABELS } from "../../../../../shared/domain/platforms";
import { SearchInput, Select, Switch, Tabs, Toolbar } from "../../../ui";
import { projectsOf, type VideoFilters } from "../hooks";
import { STATUS_ORDER, STATUS_LABEL } from "../labels";

export interface VideosToolbarProps {
  all: VideoWithPublishState[];
  filters: VideoFilters;
  /** Hide the project filter and "Mine only" (inside a project). */
  inProject: boolean;
  onChange: (patch: Partial<Record<keyof VideoFilters, string>>) => void;
}

export function VideosToolbar({ all, filters, inProject, onChange }: VideosToolbarProps) {
  const counts: Record<string, number> = { all: all.length, draft: 0, review: 0, approved: 0, published: 0 };
  for (const v of all) counts[v.status] += 1;
  return (
    <Toolbar
      end={
        !inProject ? (
          <Switch label="Mine only" checked={filters.mine === "1"} onChange={(on) => onChange({ mine: on ? "1" : "" })} className="small" />
        ) : undefined
      }
    >
      <SearchInput label="Search videos" placeholder="Search by title, description or script" value={filters.q} onChange={(q) => onChange({ q })} />
      <Tabs
        label="Filter by status"
        size="sm"
        value={filters.status}
        onChange={(status) => onChange({ status })}
        items={(["all", ...STATUS_ORDER] as const).map((s) => ({ id: s, label: s === "all" ? "All" : STATUS_LABEL[s], count: counts[s] }))}
      />
      {!inProject ? (
        <Select size="sm" className="media-select" aria-label="Project" value={filters.project} onChange={(e) => onChange({ project: e.target.value })}>
          <option value="">All projects</option>
          {projectsOf(all).map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </Select>
      ) : null}
      <Select size="sm" className="media-select" aria-label="Where posted" value={filters.where} onChange={(e) => onChange({ where: e.target.value })}>
        <option value="">Any platform</option>
        <optgroup label="Live on">
          {PLATFORMS.map((p) => (
            <option key={p} value={`on:${p}`}>
              Live on {PLATFORM_LABELS[p]}
            </option>
          ))}
        </optgroup>
        <optgroup label="Ready but missing on">
          {PLATFORMS.map((p) => (
            <option key={p} value={`off:${p}`}>
              Not yet on {PLATFORM_LABELS[p]}
            </option>
          ))}
        </optgroup>
      </Select>
    </Toolbar>
  );
}
