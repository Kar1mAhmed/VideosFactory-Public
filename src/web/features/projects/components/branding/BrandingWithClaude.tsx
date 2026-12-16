// "Make branding with Claude": the ready prompt for working out the channel's branding in a chat.
import { useState } from "react";
import type { ProjectView } from "../../../../../../shared/contracts/projects";
import { brandingPrompt } from "../../../../../../shared/domain/prompts";
import { Button, Modal, PromptBox } from "../../../../ui";

export interface BrandingWithClaudeProps {
  project: Pick<ProjectView, "slug" | "name">;
}

export function BrandingWithClaude({ project }: BrandingWithClaudeProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
        Make branding with Claude
      </Button>
      {open ? (
        <Modal title={`Branding for ${project.name}`} size="lg" onClose={() => setOpen(false)}>
          <p className="prose">Claude proposes channel names and handles, writes the bio and description, draws logo directions for you to compare, and adds the final files to this tab. You pick at every step.</p>
          <PromptBox prompt={brandingPrompt(project.slug, project.name)}>Paste it into a Claude session connected to this dashboard, then come back to this tab to see what was filled in.</PromptBox>
        </Modal>
      ) : null}
    </>
  );
}
