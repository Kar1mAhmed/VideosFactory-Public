// The line a form editing server data shows when a newer version arrived while it had unsaved edits
// (useServerDraft's `newer`): the edits are kept, and the person can load the newer version instead.
import { Button } from "./Button";

export interface NewerVersionNoticeProps {
  /** What happened and what Save does now. */
  message?: string;
  /** Drops the edits and loads the newer version. */
  onLoad: () => void;
}

export function NewerVersionNotice({
  message = "A newer version was saved meanwhile. Your edits are kept; saving them replaces it.",
  onLoad,
}: NewerVersionNoticeProps) {
  return (
    <div className="notice row between" role="status">
      <span>{message}</span>
      <Button variant="ghost" size="sm" onClick={onLoad}>
        Load it and drop my edits
      </Button>
    </div>
  );
}
