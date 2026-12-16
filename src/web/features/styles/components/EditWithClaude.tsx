// A button that opens the steps and the ready prompt for changing a style in a Claude chat. The
// prompt carries the style id and version.
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button, Field, Modal, PromptBox, Textarea, type ButtonVariant } from "../../../ui";
import { editStylePrompt } from "../prompts";

export interface EditWithClaudeProps {
  style: { id: string; name: string; version: number; project: string | null };
  variant?: ButtonVariant;
}

export function EditWithClaude({ style, variant = "ghost" }: EditWithClaudeProps) {
  const [open, setOpen] = useState(false);
  const [change, setChange] = useState("");
  return (
    <>
      <Button variant={variant} size={variant === "primary" ? "md" : "sm"} onClick={() => setOpen(true)}>
        Edit with Claude
      </Button>
      {open ? (
        <Modal title={`Edit ${style.name} with Claude`} size="lg" onClose={() => setOpen(false)}>
          <p className="prose">
            Describe the change and give Claude the prompt below. It reads the style, shows you the change before saving, and saves it as a new version. Nothing
            is lost: every older version stays under History.
          </p>
          <ol className="steps">
            <li>Say what should change. A sentence or two is enough.</li>
            <li>
              Open a Claude session that is connected to this dashboard. If none is set up yet, see <Link to="/claude">Claude</Link>.
            </li>
            <li>Paste the prompt and review the change with Claude until you are happy.</li>
            <li>When Claude says it is saved, reload this page to see the new version.</li>
          </ol>
          <Field label="What should change?">
            <Textarea
              className="styles-idea"
              placeholder="e.g. Make the palette warmer, swap the accent to a deep orange, and give the characters thicker outlines."
              value={change}
              onChange={(e) => setChange(e.target.value)}
            />
          </Field>
          <PromptBox prompt={editStylePrompt(style, change)}>
            Style id <code>{style.id}</code>, version {style.version}. The prompt already carries both.
          </PromptBox>
        </Modal>
      ) : null}
    </>
  );
}
