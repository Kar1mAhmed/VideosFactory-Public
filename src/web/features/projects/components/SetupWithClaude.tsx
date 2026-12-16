// Opens the ready prompt for setting up a project by talking with Claude: "Create with Claude" on
// the New project page, "Work with Claude" (fill in, or just point Claude at it) on a project.
import { useState } from "react";
import { Link } from "react-router-dom";
import type { ProjectSetup, ProjectView } from "../../../../../shared/contracts/projects";
import { setupPrompt, workPrompt } from "../../../../../shared/domain/prompts";
import { Button, Field, Modal, PromptBox, Tabs, Textarea, type ButtonVariant } from "../../../ui";

export interface SetupWithClaudeProps {
  project?: Pick<ProjectView, "id" | "slug" | "name">;
  setup?: ProjectSetup;
  variant?: ButtonVariant;
  label?: string;
}

type Kind = "setup" | "work";

export function SetupWithClaude({ project, setup, variant = "ghost", label }: SetupWithClaudeProps) {
  const [open, setOpen] = useState(false);
  const [about, setAbout] = useState("");
  const [kind, setKind] = useState<Kind>("setup");
  const prompt = project && kind === "work" ? workPrompt(project.slug, project.name) : setupPrompt(project?.slug ?? "", about);
  const empty = setup?.items.filter((i) => !i.done) ?? [];
  return (
    <>
      <Button variant={variant} size={variant === "primary" ? "md" : "sm"} onClick={() => setOpen(true)}>
        {label ?? (project ? "Set up with Claude" : "Create with Claude")}
      </Button>
      {open ? (
        <Modal title={project ? `Work on ${project.name} with Claude` : "Create a project with Claude"} size="lg" onClose={() => setOpen(false)}>
          <p className="prose">
            {project
              ? "Claude asks you about the channel and writes the answers into this project: concept, audience, tone, topics, instructions, voice and branding. Every change is kept under Settings, History, and can be undone."
              : "Claude asks you about the channel, creates the project and fills it in: concept, audience, tone, topics, instructions, voice and branding. You only talk."}
          </p>
          {project ? (
            <Tabs
              label="What to do with Claude"
              size="sm"
              value={kind}
              onChange={setKind}
              items={[
                { id: "setup", label: "Fill in the project" },
                { id: "work", label: "Just point Claude at it" },
              ]}
            />
          ) : null}
          {kind === "setup" ? (
            <>
              {empty.length ? <p className="small muted">Still empty: {empty.map((i) => i.label.toLowerCase()).join(", ")}.</p> : null}
              <Field label="Anything you already know" help="Optional. A sentence about the channel gives Claude a start.">
                <Textarea className="projects-short-text" placeholder="e.g. Funny animal facts for Egyptian teenagers, one minute, told like a friend talking." value={about} onChange={(e) => setAbout(e.target.value)} />
              </Field>
            </>
          ) : null}
          <PromptBox prompt={prompt}>
            Paste it into a Claude session that is connected to this dashboard. If none is set up yet, see <Link to="/claude">Claude</Link>.
            {project ? " This page shows what was filled in when you come back to it." : " The new project appears under Projects."}
          </PromptBox>
        </Modal>
      ) : null}
    </>
  );
}
