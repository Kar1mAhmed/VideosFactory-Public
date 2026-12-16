// Step 3 on the Claude page: the instructions every session reads first, with Reset to default. The
// editor takes newer text from the server (another admin, another tab) while it has no unsaved edits,
// and says so when it has.
import type { ClaudeConnectionView } from "../../../../../shared/contracts/settings";
import { useAction, useServerDraft } from "../../../lib/hooks";
import { setQueryData } from "../../../lib/query";
import { Button, MarkdownField, NewerVersionNotice } from "../../../ui";
import { CLAUDE_KEY, saveClaudeInstructions } from "../api";

export interface InstructionsSectionProps {
  /** The text sessions read now. */
  saved: string;
  defaultText: string;
}

export function InstructionsSection({ saved, defaultText }: InstructionsSectionProps) {
  // The text has no version number of its own: the text is its version.
  const text = useServerDraft(saved, saved);
  const save = useAction(
    async () => {
      const sent = text.draft;
      await saveClaudeInstructions(sent);
      return sent;
    },
    {
      success: "Instructions saved",
      onSuccess: (sent) => {
        text.saved(sent, sent);
        setQueryData<ClaudeConnectionView | undefined>(CLAUDE_KEY, (old) => (old ? { ...old, instructions: sent } : old));
      },
    },
  );

  return (
    <section className="stack" aria-labelledby="instructions-title">
      <div className="row between">
        <h2 className="h2" id="instructions-title">
          3. Instructions Claude reads first
        </h2>
        <div className="row">
          <Button variant="ghost" size="sm" disabled={text.draft === defaultText} onClick={() => text.setDraft(defaultText)}>
            Reset to default
          </Button>
          <Button size="sm" disabled={!text.dirty} pending={save.pending} pendingLabel="Saving…" onClick={() => void save.run()}>
            {text.dirty ? "Save" : "Saved"}
          </Button>
        </div>
      </div>
      <p className="muted prose">
        Every session gets this text when it calls get_started, followed by the list of projects, styles and skills. Edit it to change how Claude works across
        all projects. Reset to default puts the starter text in the editor; nothing changes until you save.
      </p>
      {text.newer ? (
        <NewerVersionNotice message="The instructions were changed meanwhile. Your edits are kept; saving them replaces that change." onLoad={text.discard} />
      ) : null}
      <MarkdownField label="Instructions for Claude" minHeight={460} value={text.draft} onChange={text.setDraft} />
    </section>
  );
}
