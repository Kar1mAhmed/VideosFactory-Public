// The grey filter bar: "Mine only", project, platform, channel, posted within, search, Clear filters. Every value
// is in the URL (useAnalyticsFilters), so the view can be shared.
import { PLATFORMS } from "../../../../../shared/domain/platforms";
import { Button, Field, SearchInput, Select, Switch } from "../../../ui";
import { POSTED_WITHIN, type AnalyticsFilters as Filters, type FiltersPatch } from "../hooks/useAnalyticsFilters";
import { platformLabel } from "../stats";

export interface AnalyticsFiltersProps {
  filters: Filters;
  projects: { id: string; name: string }[];
  /** Platforms that have something posted. */
  platforms: string[];
  channels: string[];
  filtered: boolean;
  onChange: (patch: FiltersPatch) => void;
  onClear: () => void;
}

export function AnalyticsFilters({ filters: f, projects, platforms, channels, filtered, onChange, onClear }: AnalyticsFiltersProps) {
  return (
    <section className="an-filters" aria-label="Filters">
      <Switch
        label="Mine only"
        checked={f.mine === "1"}
        onChange={(on) => onChange({ mine: on ? "1" : "", project: "", channel: "" })}
        className="small an-mine"
      />
      <Field label="Project" className="an-filter">
        <Select value={f.project} onChange={(e) => onChange({ project: e.target.value, channel: "" })}>
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Platform" className="an-filter">
        <Select value={f.platform} onChange={(e) => onChange({ platform: e.target.value, channel: "" })}>
          <option value="">All platforms</option>
          {PLATFORMS.map((p) => (
            <option key={p} value={p} disabled={!platforms.includes(p) && f.platform !== p}>
              {platformLabel(p)}
              {platforms.includes(p) ? "" : " (nothing posted)"}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Channel" className="an-filter">
        <Select value={f.channel} onChange={(e) => onChange({ channel: e.target.value })}>
          <option value="">All channels</option>
          {channels.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>
      </Field>
      <Field label="Posted" className="an-filter">
        <Select options={POSTED_WITHIN} value={f.posted} onChange={(e) => onChange({ posted: e.target.value })} />
      </Field>
      <div className="field an-filter an-filter-search">
        <span className="label">Search</span>
        <SearchInput label="Search videos" placeholder="Video title or project" value={f.q} onChange={(q) => onChange({ q })} />
      </div>
      {filtered ? (
        <Button variant="soft" size="sm" className="an-clear" onClick={onClear}>
          Clear filters
        </Button>
      ) : null}
    </section>
  );
}
