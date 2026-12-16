// The top of a component's page: the name Claude knows it by (with a copy button), where it belongs,
// the Always use switch, and the ready requests for Claude.
import { Link } from "react-router-dom";
import type { ComponentDetailView } from "../../../../../shared/contracts/components";
import { plural, when } from "../../../lib/format";
import { IdChip, Switch } from "../../../ui";
import { AskClaude } from "../../sources";
import { componentPrompts, kindLabel } from "../labels";

export interface ComponentSummaryProps {
  detail: ComponentDetailView;
  onAlwaysUse: (on: boolean) => void;
}

export function ComponentSummary({ detail, onAlwaysUse }: ComponentSummaryProps) {
  const { component: c, shown, files } = detail;
  return (
    <div className="card source-id">
      <span className="label">Component</span>
      <IdChip value={c.slug} title="The component name Claude knows it by" />
      <p className="small muted">
        {kindLabel(c.kind)} of <Link to={`/projects/${c.projectId}/components`}>{c.projectName}</Link>. Version {shown.version} of {c.version},{" "}
        {plural(files.length, "file")}, saved {when(shown.createdAt)}
        {shown.createdByName ? ` by ${shown.createdByName}` : ""}.
      </p>
      {c.status === "active" ? (
        <div className="stack tight">
          <Switch label={<strong>Always use</strong>} checked={c.alwaysUse} onChange={onAlwaysUse} />
          <p className="small muted">
            {c.alwaysUse
              ? "Every new video uses this piece as it is. Claude asks before changing how it looks."
              : "Off: Claude uses this piece when it fits a shot, and builds something else when it does not."}
          </p>
        </div>
      ) : null}
      <AskClaude label="Ask Claude to work with it" requests={componentPrompts(c)} />
    </div>
  );
}
