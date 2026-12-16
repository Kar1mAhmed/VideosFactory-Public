// "Request changes" in the review dialog: a note for Claude, and the video goes back to draft.
import { useState, type FormEvent } from "react";
import { useAction } from "../../../lib/hooks";
import { Button, Field, Textarea } from "../../../ui";
import { saveVideo } from "../../media";

export interface RequestChangesFormProps {
  videoId: string;
  onSent: () => void;
}

export function RequestChangesForm({ videoId, onSent }: RequestChangesFormProps) {
  const [note, setNote] = useState("");
  const send = useAction(() => saveVideo(videoId, { status: "draft", notes: note.trim() }), { success: "Sent back for changes", onSuccess: onSent });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim()) void send.run();
  };
  return (
    <form onSubmit={submit} className="stack tight">
      <Field label="What needs to change?">
        <Textarea
          rows={3}
          autoFocus
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Describe what Claude should fix in the next version…"
          required
        />
      </Field>
      <Button type="submit" variant="ghost" size="sm" className="pself-start" pending={send.pending} disabled={!note.trim()}>
        Send back to draft
      </Button>
    </form>
  );
}
