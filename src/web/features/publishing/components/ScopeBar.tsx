// The Publishing page's scope, picked once at the top: project, platform, channel. Everything
// below follows it, and it lives in the URL.
import type { SocialAccountView } from "../../../../../shared/contracts/publishing";
import type { ProjectListItem } from "../../../../../shared/contracts/projects";
import { PLATFORMS } from "../../../../../shared/domain/platforms";
import { Button, Select, Tabs } from "../../../ui";
import { channelsInScope } from "../scope";
import type { Scope } from "../hooks";
import { PLATFORM_LABELS } from "../labels";

export interface ScopeBarProps {
  scope: Scope;
  projects: Pick<ProjectListItem, "id" | "name">[];
  accounts: SocialAccountView[];
  onChange: (patch: { project?: string; platform?: string; channel_id?: string }) => void;
}

type PlatformTab = Scope["platform"] | "all";

export function ScopeBar({ scope, projects, accounts, onChange }: ScopeBarProps) {
  const choices = channelsInScope(accounts, scope);
  const channel = accounts.find((a) => a.id === scope.channel);
  const scoped = !!(scope.project || scope.platform || scope.channel);
  const pickPlatform = (p: PlatformTab) => {
    const platform = p === "all" ? "" : p;
    onChange({ platform, channel_id: channel && platform && channel.platform !== platform ? "" : scope.channel });
  };
  return (
    <div className="pub-scope" role="group" aria-label="Scope">
      <label className="pub-scope-field">
        <span className="pub-scope-label">Project</span>
        <Select value={scope.project} onChange={(e) => onChange({ project: e.target.value, channel_id: "" })}>
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </label>
      <div className="pub-scope-field">
        <span className="pub-scope-label" aria-hidden="true">
          Platform
        </span>
        <Tabs<PlatformTab>
          label="Platform"
          size="sm"
          value={scope.platform || "all"}
          onChange={pickPlatform}
          items={[{ id: "all", label: "All" }, ...PLATFORMS.map((p) => ({ id: p, label: PLATFORM_LABELS[p] }))]}
        />
      </div>
      <label className="pub-scope-field">
        <span className="pub-scope-label">Channel</span>
        <Select
          value={scope.channel}
          disabled={!choices.length}
          onChange={(e) => onChange({ channel_id: e.target.value, platform: accounts.find((a) => a.id === e.target.value)?.platform ?? scope.platform })}
        >
          <option value="">{choices.length ? "All channels" : "No channel"}</option>
          {choices.map((a) => (
            <option key={a.id} value={a.id}>
              {a.displayName || "Unnamed"} · {PLATFORM_LABELS[a.platform]}
              {scope.project ? "" : ` · ${a.projectName}`}
            </option>
          ))}
        </Select>
      </label>
      {scoped ? (
        <Button variant="soft" size="sm" className="pub-scope-clear" onClick={() => onChange({ project: "", platform: "", channel_id: "" })}>
          Clear scope
        </Button>
      ) : null}
    </div>
  );
}
