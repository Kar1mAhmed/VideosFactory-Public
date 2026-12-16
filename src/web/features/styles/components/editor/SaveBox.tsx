// Saving the style: which version is being edited, whether anything is unsaved, a note for the
// history, and the Save button (also Ctrl+S or ⌘S).
import { Button, Input } from "../../../../ui";

export interface SaveBoxProps {
  version: number;
  dirty: boolean;
  note: string;
  onNote: (note: string) => void;
  saving: boolean;
  onSave: () => void;
}

export function SaveBox({ version, dirty, note, onNote, saving, onSave }: SaveBoxProps) {
  return (
    <div className="save-box">
      <div className="small">
        <strong>Version {version}</strong>
        <span className="muted"> · {dirty ? "unsaved changes" : "all changes saved"}</span>
      </div>
      <Input aria-label="What changed" placeholder="What changed? (optional)" value={note} onChange={(e) => onNote(e.target.value)} />
      <Button block disabled={!dirty} pending={saving} pendingLabel="Saving…" onClick={onSave}>
        {dirty ? `Save as version ${version + 1}` : "Saved"}
      </Button>
      {dirty ? <p className="help">Shortcut: Ctrl+S (⌘S on Mac).</p> : null}
      <p className="help">
        Frames are saved pictures of the style. They do not change as you edit the settings: upload new ones in Examples when the look changes.
      </p>
    </div>
  );
}
