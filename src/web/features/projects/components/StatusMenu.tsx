// A project's status under its title, changed in one click: the new status shows at once and goes
// back, with a toast, if the save fails.
import type { ProjectStatus, ProjectView } from "../../../../../shared/contracts/projects";
import { useAction } from "../../../lib/hooks";
import { Icon, Menu, StatusChip } from "../../../ui";
import { changeProjectStatus } from "../hooks";
import { STATUS_CHOICES, STATUS_HINT, STATUS_LABEL, STATUS_TONE } from "../labels";

export interface StatusMenuProps {
  /** The cache key of the project page. */
  pageKey: string;
  project: ProjectView;
}

export function StatusMenu({ pageKey, project }: StatusMenuProps) {
  const change = useAction((status: ProjectStatus) => changeProjectStatus(pageKey, project, status), {
    success: (saved) => `Status: ${STATUS_LABEL[saved.project.status].toLowerCase()}`,
  });
  return (
    <Menu
      align="start"
      ariaLabel={`Status: ${STATUS_LABEL[project.status]}. Change status`}
      label={
        <>
          <StatusChip tone={STATUS_TONE[project.status]}>{STATUS_LABEL[project.status]}</StatusChip>
          <Icon name="chevronDown" size={14} />
        </>
      }
      items={STATUS_CHOICES.map((s) => ({
        label: (
          <span className="projects-status-item">
            <StatusChip tone={STATUS_TONE[s]}>{STATUS_LABEL[s]}</StatusChip>
            <span className="small muted">{STATUS_HINT[s]}</span>
          </span>
        ),
        disabled: s === project.status,
        onSelect: () => void change.run(s),
      }))}
    />
  );
}
