// "What Claude sees": the exact production brief a Claude session receives for this project.
import { useQuery } from "../../../../lib/query";
import { CopyButton, MarkdownSections, QueryState, SkeletonText } from "../../../../ui";
import { getProjectBrief, projectBriefKey } from "../../api";

export interface BriefTabProps {
  projectId: string;
}

export function BriefTab({ projectId }: BriefTabProps) {
  const brief = useQuery(projectBriefKey(projectId), () => getProjectBrief(projectId));
  return (
    <div className="stack">
      <div className="row between">
        <p className="muted prose">Exactly what a Claude session receives when it asks for this project's production brief: the style contract, guides, instructions and skills in one document.</p>
        {brief.data ? <CopyButton text={brief.data} label="Copy brief" /> : null}
      </div>
      <QueryState query={brief} skeleton={<SkeletonText lines={12} />}>
        {(text) => <MarkdownSections text={text} />}
      </QueryState>
    </div>
  );
}
