// An idea's thread: notes from people and Claude, and status changes written by the server, oldest
// first, with a box to add a note (Ctrl+Enter or the button).
import { useState, type FormEvent } from "react";
import type { IdeaNoteView } from "../../../../../shared/contracts/ideas";
import { exactTime, when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { Button, ClaudeAvatar, Textarea } from "../../../ui";
import { addIdeaNote } from "../api";
import { storeIdea } from "../hooks";

export interface IdeaThreadProps {
  number: number;
  notes: IdeaNoteView[];
}

export function IdeaThread({ number, notes }: IdeaThreadProps) {
  const [note, setNote] = useState("");
  const add = useAction(() => addIdeaNote(number, note), {
    onSuccess: (d) => {
      storeIdea(d);
      setNote("");
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (note.trim()) void add.run();
  };

  return (
    <section className="stack tight" aria-labelledby="idea-thread">
      <h2 className="h3" id="idea-thread">
        Thread
      </h2>
      {notes.length ? (
        <ul className="idea-thread">
          {notes.map((n) =>
            n.kind === "event" ? (
              <li key={n.id} className="small muted">
                {n.body} <span title={exactTime(n.createdAt)}>{when(n.createdAt)}</span>
              </li>
            ) : (
              <li key={n.id}>
                <p className="small idea-note-head">
                  {n.authorKind === "claude" ? <ClaudeAvatar size="xs" decorative /> : null}
                  <strong>{n.authorName}</strong> <span className="muted">{when(n.createdAt)}</span>
                </p>
                <div className="idea-note-body">{n.body}</div>
              </li>
            ),
          )}
        </ul>
      ) : (
        <p className="small muted">Notes on what was tried and learned go here, from people and from Claude.</p>
      )}
      <form className="stack tight" onSubmit={submit}>
        <Textarea
          rows={3}
          placeholder="Add a note"
          aria-label="Add a note"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit(e);
          }}
        />
        <div className="row end">
          <Button type="submit" size="sm" disabled={!note.trim()} pending={add.pending}>
            Add note
          </Button>
        </div>
      </form>
    </section>
  );
}
