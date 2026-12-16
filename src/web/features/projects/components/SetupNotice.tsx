// The sun-yellow bar on a project that is not fully set up: how much is filled, what is still
// empty, and the way to fill it by talking with Claude. A thin meter shows the progress.
import type { ProjectSetup, ProjectView } from "../../../../../shared/contracts/projects";
import { SetupWithClaude } from "./SetupWithClaude";

export interface SetupNoticeProps {
  project: ProjectView;
  setup: ProjectSetup;
}

export function SetupNotice({ project, setup }: SetupNoticeProps) {
  const empty = setup.items.filter((i) => !i.done);
  if (!empty.length) return null;
  return (
    <div className="setup-note" data-theme="light">
      <div className="setup-note-text">
        <strong>
          Setup: {setup.done} of {setup.total} filled
        </strong>
        <span className="setup-note-bar" role="progressbar" aria-label="Setup filled" aria-valuemin={0} aria-valuemax={setup.total} aria-valuenow={setup.done}>
          <span style={{ "--w": `${Math.round((setup.done / Math.max(1, setup.total)) * 100)}%` }} />
        </span>
        <span className="small setup-note-muted">Still empty: {empty.map((i) => i.label.toLowerCase()).join(", ")}.</span>
      </div>
      <SetupWithClaude project={project} setup={setup} variant="primary" />
    </div>
  );
}
