// Writing a comment for Claude: on one script (with the words selected in it quoted), or a note
// for every script. Ctrl+Enter sends; Escape leaves the box.
import { useState, type Ref } from "react";
import type { ScriptView } from "../../../../../shared/contracts/scripts";
import { useAction } from "../../../lib/hooks";
import { Button, Checkbox, Textarea } from "../../../ui";
import { addComment } from "../api";
import { storeNewComment } from "../hooks";

export interface CommentBoxProps {
  projectId: string;
  /** The script it is about; none for a note on every script. */
  script?: ScriptView;
  quote?: string;
  clearQuote?: () => void;
  inputRef?: Ref<HTMLTextAreaElement>;
  placeholder: string;
  /** After the comment is saved (the review list keeps the script in view). */
  onSent?: () => void;
}

export function CommentBox({ projectId, script, quote = "", clearQuote, inputRef, placeholder, onSent }: CommentBoxProps) {
  const [text, setText] = useState("");
  const [everyScript, setEveryScript] = useState(false);
  const general = !script;
  const send = useAction(() => addComment(projectId, { scriptId: script?.id, scope: general || everyScript ? "project" : "script", quote, body: text }), {
    success: script?.status === "review" ? "Comment saved. The script is marked: changes asked." : "Comment saved",
    onSuccess: (c) => {
      storeNewComment(projectId, c);
      setText("");
      setEveryScript(false);
      clearQuote?.();
      onSent?.();
    },
  });
  const submit = () => {
    if (text.trim()) void send.run();
  };
  return (
    <div className="sc-compose">
      {quote ? (
        <div className="sc-quote-pick" dir="auto">
          <span className="small muted">On the words:</span> “{quote}”
          <Button variant="ghost" size="sm" onClick={clearQuote}>
            Remove
          </Button>
        </div>
      ) : null}
      <Textarea
        ref={inputRef}
        className={text ? "sc-compose-box open" : "sc-compose-box"}
        aria-label={general ? "Note for every script" : "Comment"}
        dir="auto"
        rows={text ? 3 : 1}
        placeholder={placeholder}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === "Enter") submit();
          if (e.key === "Escape") e.currentTarget.blur();
        }}
      />
      {text.trim() ? (
        <div className="sc-compose-foot">
          {!general ? (
            <Checkbox
              className="small"
              label="Applies to every script"
              title="Claude also turns it into a rule for every script in this project"
              checked={everyScript}
              onChange={setEveryScript}
            />
          ) : (
            <span />
          )}
          <div className="row">
            <span className="small muted">Ctrl+Enter</span>
            <Button size="sm" pending={send.pending} pendingLabel="Sending…" onClick={submit}>
              Send comment
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
