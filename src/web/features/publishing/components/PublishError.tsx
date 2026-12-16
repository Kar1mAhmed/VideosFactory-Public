// Why a post failed: the plain sentence and what to do first, the platform's own message (codes
// and all) folded under "Technical details" for the team. shared/domain/publish-errors.ts.
import { useState } from "react";
import { friendlyPublishError } from "../../../../../shared/domain/publish-errors";
import type { Platform } from "../../../../../shared/domain/platforms";
import { Button, CopyButton } from "../../../ui";

export interface PublishErrorProps {
  /** The error the publisher stored. */
  raw: string;
  platform: Platform;
}

export function PublishError({ raw, platform }: PublishErrorProps) {
  const [open, setOpen] = useState(false);
  const e = friendlyPublishError(raw, platform);
  return (
    <span className="pub-error">
      <strong>{e.message}</strong> {e.fix}{" "}
      <Button variant="ghost" size="sm" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "Hide technical details" : "Technical details"}
      </Button>
      {open ? (
        <span className="pub-error-raw">
          <code>{raw}</code> <CopyButton text={raw} label="Copy" />
        </span>
      ) : null}
    </span>
  );
}
