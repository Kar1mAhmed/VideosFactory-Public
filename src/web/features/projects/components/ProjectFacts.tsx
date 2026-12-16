// What sits under a project's title: status (changeable), language, the Project ID to give Claude,
// the description, and who owns and made it.
import type { ProjectView } from "../../../../../shared/contracts/projects";
import { calendarDate } from "../../../lib/format";
import { Chip, IdChip } from "../../../ui";
import { languageLabel } from "../labels";
import { StatusMenu } from "./StatusMenu";

export interface ProjectFactsProps {
  pageKey: string;
  project: ProjectView;
}

export function ProjectFacts({ pageKey, project: p }: ProjectFactsProps) {
  return (
    <div className="projects-facts">
      <div className="projects-facts-row">
        <StatusMenu pageKey={pageKey} project={p} />
        <Chip tone="soft">{languageLabel(p.language)}</Chip>
        <IdChip label="Project ID" value={p.slug} title={`Copy the project ID. Claude also accepts the internal id ${p.id} or the project's name.`} />
      </div>
      {p.description ? (
        <p className="projects-facts-desc prose" dir="auto">
          {p.description}
        </p>
      ) : null}
      <p className="small muted">
        Owner: {p.ownerName ?? "unassigned"}. Created by {p.createdByName ?? "someone no longer here"} on {calendarDate(p.createdAt)}.
      </p>
    </div>
  );
}
