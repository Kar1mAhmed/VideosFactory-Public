// A ready prompt for a Claude session: a label, the prompt in a mono box, a copy button and a short
// note on where to paste it (DESIGN.md: work that happens in Claude starts from a ready prompt).
import { useId, type ReactNode } from "react";
import { CopyButton } from "./CopyButton";

export interface PromptBoxProps {
  prompt: string;
  label?: string;
  /** Replaces the copy button (a "Save request and copy" button). */
  action?: ReactNode;
  /** A short note under the box. */
  children?: ReactNode;
}

export function PromptBox({ prompt, label = "Prompt for Claude", action, children }: PromptBoxProps) {
  const id = useId();
  return (
    <div className="prompt-panel">
      <div className="prompt-panel-head">
        <span className="label" id={id}>
          {label}
        </span>
        {action ?? <CopyButton text={prompt} label="Copy prompt" />}
      </div>
      <div className="prompt-box" role="region" aria-labelledby={id} tabIndex={0}>
        {prompt}
      </div>
      {children ? <p className="small muted">{children}</p> : null}
    </div>
  );
}
