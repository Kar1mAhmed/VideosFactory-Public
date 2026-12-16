// The top of a source's page: the id a person quotes to Claude (with a copy button), where it
// belongs, which version is shown, and the three ready requests.
import { Link } from "react-router-dom";
import type { PackageShownView, SourceView } from "../../../../../shared/contracts/sources";
import { plural, when } from "../../../lib/format";
import { IdChip } from "../../../ui";
import { languageLabel } from "../../projects";
import { sourcePrompts } from "../labels";
import { AskClaude } from "./AskClaude";

export interface SourceSummaryProps {
  source: SourceView;
  shown: PackageShownView;
  fileCount: number;
}

export function SourceSummary({ source: s, shown, fileCount }: SourceSummaryProps) {
  return (
    <div className="card source-id">
      <span className="label">Source id</span>
      <IdChip value={s.id} />
      <p className="small muted">
        <Link to={`/projects/${s.projectId}/sources`}>{s.projectName}</Link>
        {s.language ? `, ${languageLabel(s.language)}` : ""}. Version {shown.version} of {s.version}, {plural(fileCount, "file")}, saved {when(shown.createdAt)}
        {shown.createdByName ? ` by ${shown.createdByName}` : ""}.
      </p>
      <AskClaude label="Ask Claude to work on it" requests={sourcePrompts(s.id, s.title)} />
    </div>
  );
}
