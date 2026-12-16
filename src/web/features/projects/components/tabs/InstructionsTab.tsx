// A project's Instructions tab: the rules that apply only to this project, in Markdown. The editor
// takes newer text from the server (Claude's edit_project_instructions, another tab) while it has no
// unsaved edits, and says so when it has.
import type { ProjectSetup, ProjectView } from "../../../../../../shared/contracts/projects";
import { useAction, useServerDraft } from "../../../../lib/hooks";
import { Button, MarkdownField, NewerVersionNotice } from "../../../../ui";
import { updateProject } from "../../api";

export interface InstructionsTabProps {
  project: ProjectView;
  onSaved: (project: ProjectView, setup?: ProjectSetup) => void;
}

const PLACEHOLDER = "e.g.\n- Every video opens with a question.\n- Never mention competitors by name.\n- End with one sentence that sets up the next video.";

export function InstructionsTab({ project, onSaved }: InstructionsTabProps) {
  const text = useServerDraft(project.customInstructions, project.updatedAt);
  const save = useAction(() => updateProject(project.id, { customInstructions: text.draft }), {
    success: "Instructions saved",
    onSuccess: (saved) => {
      text.saved(saved.project.customInstructions, saved.project.updatedAt);
      onSaved(saved.project, saved.setup);
    },
  });
  return (
    <div className="form">
      <p className="muted prose">
        Rules that apply only to this project: what the channel covers, what to avoid, how to open and close, recurring segments. Claude reads them with the style and the global skills before every video.
      </p>
      {text.newer ? <NewerVersionNotice message="The instructions were changed meanwhile. Your edits are kept; saving them replaces that change." onLoad={text.discard} /> : null}
      <MarkdownField label="Project instructions" minHeight={380} value={text.draft} onChange={text.setDraft} placeholder={PLACEHOLDER} />
      <Button className="self-start" disabled={!text.dirty} pending={save.pending} pendingLabel="Saving…" onClick={() => void save.run()}>
        {text.dirty ? "Save instructions" : "Saved"}
      </Button>
    </div>
  );
}
