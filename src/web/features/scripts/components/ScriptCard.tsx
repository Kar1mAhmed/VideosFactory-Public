// One script in the review column: head, text (or the editor), Claude's note, what was made from
// it, its comments, the comment box and the decisions. The left edge carries the status colour.
import { useEffect, useRef, useState } from "react";
import type { CommentView, ScriptStatus, ScriptView } from "../../../../../shared/contracts/scripts";
import { useAction } from "../../../lib/hooks";
import { Button, CopyButton, Textarea, useConfirm } from "../../../ui";
import { deleteScript, editScript } from "../api";
import { dropScript, storeScript, type CardHandle } from "../hooks";
import { isDecidable } from "../labels";
import { CommentBox } from "./CommentBox";
import { CommentThread } from "./CommentThread";
import { ScriptHead } from "./ScriptHead";
import { ScriptMade } from "./ScriptMade";
import { ScriptText } from "./ScriptText";

export interface ScriptCardProps {
  index: number;
  script: ScriptView;
  comments: CommentView[];
  /** The project's target video length in seconds. */
  target: number;
  focused: boolean;
  onFocus: () => void;
  /** Lets the keyboard reach this card (C, E, scrolling to it). */
  register: (id: string, handle: CardHandle | null) => void;
  onDecide: (status: ScriptStatus) => void;
  /** A comment was sent: its status may change, and it stays in view. */
  onKeep: () => void;
}

export function ScriptCard({ index, script: s, comments, target, focused, onFocus, register, onDecide, onKeep }: ScriptCardProps) {
  const [draft, setDraft] = useState<{ title: string; body: string } | null>(null);
  const [quote, setQuote] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);
  const decidable = isDecidable(s.status);

  const startEdit = () => {
    if (s.status !== "produced") setDraft({ title: s.title, body: s.body });
  };
  const confirm = useConfirm();
  const remove = useAction(() => deleteScript(s.id), { success: `Deleted "${s.title}"`, onSuccess: () => dropScript(s.projectId, s.id) });
  const askDelete = async () => {
    const made = s.voiceover || s.video ? " The voiceover and video made from it stay." : "";
    if (await confirm("Delete script", `"${s.title}" leaves the Scripts tab.${made} A Claude session can bring it back (restore_script).`)) void remove.run();
  };
  const save = useAction(() => editScript(s.id, { ...(draft ?? {}), note: "Edited in the dashboard" }), {
    success: (saved) => (saved.version !== s.version ? `Saved as version ${saved.version}` : "Nothing changed"),
    onSuccess: (saved) => {
      storeScript(s.projectId, saved);
      setDraft(null);
    },
  });

  // The latest handlers, for the keyboard (registered once per card element).
  const latest = useRef({ startEdit });
  latest.current = { startEdit };
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    register(s.id, {
      el,
      comment: () => {
        box.current?.focus();
        box.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      },
      edit: () => latest.current.startEdit(),
    });
    return () => register(s.id, null);
  }, [register, s.id]);

  return (
    <article ref={ref} className={`sc-card${focused ? " focused" : ""} st-${s.status}`} onMouseDown={onFocus} onFocusCapture={onFocus} aria-label={s.title}>
      <ScriptHead index={index} script={s} target={target} draftTitle={draft?.title} onDraftTitle={(title) => setDraft((d) => (d ? { ...d, title } : d))} />

      {draft ? (
        <Textarea
          className="sc-edit"
          aria-label="Script text"
          dir="auto"
          value={draft.body}
          autoFocus
          onChange={(e) => setDraft({ ...draft, body: e.target.value })}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") void save.run();
          }}
        />
      ) : (
        <ScriptText script={s} onQuote={setQuote} />
      )}

      {s.notes && !draft ? (
        <p className="sc-notes small" dir="auto">
          <strong>Claude's note:</strong> {s.notes}
        </p>
      ) : null}

      <ScriptMade script={s} />
      <CommentThread projectId={s.projectId} comments={comments} />

      {draft ? (
        <div className="row">
          <Button size="sm" pending={save.pending} pendingLabel="Saving…" onClick={() => void save.run()}>
            Save as a new version
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
            Cancel
          </Button>
          <span className="small muted">Ctrl+Enter saves. Your edit keeps the script's status.</span>
        </div>
      ) : (
        <>
          {s.status !== "produced" ? (
            <CommentBox
              projectId={s.projectId}
              script={s}
              quote={quote}
              clearQuote={() => setQuote("")}
              inputRef={box}
              placeholder={decidable ? "What should change? Claude reads this and revises." : "Comment for Claude"}
              onSent={onKeep}
            />
          ) : null}
          <div className="sc-actions">
            {decidable ? (
              <>
                <Button size="sm" onClick={() => onDecide("approved")}>
                  Approve
                </Button>
                <Button variant="danger" size="sm" onClick={() => onDecide("rejected")}>
                  Reject
                </Button>
              </>
            ) : s.status === "approved" ? (
              <>
                <Button variant="ghost" size="sm" onClick={() => onDecide("review")}>
                  Undo approval
                </Button>
                <Button variant="ghost" size="sm" onClick={() => onDecide("rejected")}>
                  Reject
                </Button>
              </>
            ) : s.status === "rejected" ? (
              <Button variant="ghost" size="sm" onClick={() => onDecide("review")}>
                Bring back for review
              </Button>
            ) : null}
            {s.status !== "produced" ? (
              <Button variant="ghost" size="sm" onClick={startEdit}>
                Edit text
              </Button>
            ) : null}
            <CopyButton text={s.body} label="Copy text" />
            <Button variant="ghost" size="sm" pending={remove.pending} pendingLabel="Deleting…" onClick={() => void askDelete()}>
              Delete
            </Button>
          </div>
        </>
      )}
    </article>
  );
}
