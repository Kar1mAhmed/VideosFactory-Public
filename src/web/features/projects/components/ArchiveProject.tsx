// The quiet zone at the end of a project's settings: archive the project.
import { useNavigate } from "react-router-dom";
import type { ProjectView } from "../../../../../shared/contracts/projects";
import { useAction } from "../../../lib/hooks";
import { Button, useConfirm } from "../../../ui";
import { archiveProject } from "../api";
import { forgetProject } from "../hooks";

export interface ArchiveProjectProps {
  project: Pick<ProjectView, "id" | "name">;
}

export function ArchiveProject({ project }: ArchiveProjectProps) {
  const nav = useNavigate();
  const confirm = useConfirm();
  const archive = useAction(() => archiveProject(project.id), {
    success: "Project archived",
    onSuccess: () => {
      forgetProject(project.id);
      nav("/");
    },
  });
  const ask = async () => {
    if (await confirm("Archive project", `"${project.name}" disappears from the dashboard and Claude stops seeing it.`)) void archive.run();
  };
  return (
    <div className="quiet-zone">
      <div>
        <strong>Archive this project</strong>
        <p className="small muted">It disappears from the dashboard and Claude stops seeing it.</p>
      </div>
      <Button variant="danger" size="sm" pending={archive.pending} onClick={() => void ask()}>
        Archive project
      </Button>
    </div>
  );
}
