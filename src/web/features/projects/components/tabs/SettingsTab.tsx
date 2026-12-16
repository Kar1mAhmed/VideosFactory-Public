// A project's Settings tab: details and production settings, the history of changes with Undo, and
// archiving at the end of the page.
import type { ProjectSetup, ProjectView } from "../../../../../../shared/contracts/projects";
import { ArchiveProject } from "../ArchiveProject";
import { ProjectHistory } from "../ProjectHistory";
import { SettingsForm } from "../SettingsForm";

export interface SettingsTabProps {
  project: ProjectView;
  onSaved: (project: ProjectView, setup?: ProjectSetup) => void;
}

export function SettingsTab({ project, onSaved }: SettingsTabProps) {
  return (
    <div className="stack projects-settings">
      <SettingsForm project={project} onSaved={(saved) => onSaved(saved.project, saved.setup)} />
      <ProjectHistory project={project} onRestored={(saved) => onSaved(saved.project, saved.setup)} />
      <ArchiveProject project={project} />
    </div>
  );
}
