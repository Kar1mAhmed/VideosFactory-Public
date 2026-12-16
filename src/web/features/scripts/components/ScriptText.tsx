// A script's text, at reading size. Selecting words quotes them in the comment box. From version 2,
// "Show what changed" marks the words added and removed since the previous version.
import { useState } from "react";
import type { ScriptView } from "../../../../../shared/contracts/scripts";
import { useQuery } from "../../../lib/query";
import { Button } from "../../../ui";
import { listScriptVersions, scriptVersionsKey } from "../api";
import { WordDiff } from "./WordDiff";

export interface ScriptTextProps {
  script: ScriptView;
  /** Words selected in the text (under 600 characters). */
  onQuote: (text: string) => void;
}

export function ScriptText({ script: s, onQuote }: ScriptTextProps) {
  const [diff, setDiff] = useState(false);
  const versions = useQuery(scriptVersionsKey(s.id, s.version), () => listScriptVersions(s.id), { enabled: diff && s.version > 1 });
  const prev = versions.data?.find((v) => v.version === s.version - 1);
  const note = versions.data?.find((v) => v.version === s.version)?.note;
  const showDiff = diff && !!prev;

  return (
    <>
      {showDiff ? (
        <div className="sc-body" dir="auto">
          <WordDiff from={prev.body} to={s.body} />
        </div>
      ) : (
        <div
          className="sc-body"
          dir="auto"
          title="Select words to quote them in a comment"
          onMouseUp={() => {
            const sel = window.getSelection()?.toString().trim() ?? "";
            if (sel && sel.length < 600) onQuote(sel);
          }}
        >
          {s.body}
        </div>
      )}
      {s.version > 1 ? (
        <div className="row small">
          <Button variant="soft" size="sm" pending={diff && versions.loading} onClick={() => setDiff(!diff)}>
            {diff ? "Show the clean text" : `Show what changed since v${s.version - 1}`}
          </Button>
          {showDiff && note ? <span className="muted">{note}</span> : null}
          {diff && versions.error && !versions.data ? <span className="text-danger">{versions.error}</span> : null}
        </div>
      ) : null}
    </>
  );
}
