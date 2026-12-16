// A script card's head: its number in the list, title (or the title field while editing), status,
// version, length against the project's target, who wrote it and who decided.
import type { ScriptView } from "../../../../../shared/contracts/scripts";
import { when } from "../../../lib/format";
import { Chip, Input, StatusChip } from "../../../ui";
import { STATUS_LABEL, STATUS_TONE, WORDS_PER_SECOND } from "../labels";

export interface ScriptHeadProps {
  index: number;
  script: ScriptView;
  /** The project's target length in seconds. */
  target: number;
  /** While editing: the title being typed. */
  draftTitle?: string;
  onDraftTitle?: (title: string) => void;
}

export function ScriptHead({ index, script: s, target, draftTitle, onDraftTitle }: ScriptHeadProps) {
  const seconds = Math.round(s.words / WORDS_PER_SECOND);
  const long = target > 0 && seconds > target * 1.15;
  return (
    <header className="sc-head">
      <span className="sc-num">{index}</span>
      <div className="sc-head-text">
        {draftTitle !== undefined ? (
          <Input aria-label="Title" dir="auto" value={draftTitle} onChange={(e) => onDraftTitle?.(e.target.value)} />
        ) : (
          <h3 className="sc-title" dir="auto">
            {s.title}
          </h3>
        )}
        <div className="sc-meta small muted">
          <StatusChip tone={STATUS_TONE[s.status]} className={`sc-${s.status}`}>
            {STATUS_LABEL[s.status]}
          </StatusChip>
          {s.version > 1 ? <Chip tone="soft">v{s.version}</Chip> : null}
          <span className={long ? "sc-long" : ""} title={`About ${WORDS_PER_SECOND} words a second. Target: ${target} s.`}>
            {s.words} words · ≈ {seconds} s
          </span>
          <span>
            {s.createdByName ?? "Unknown"}, {when(s.createdAt)}
          </span>
          {s.decidedBy && (s.status === "approved" || s.status === "rejected") ? (
            <span>
              {s.status === "approved" ? "Approved" : "Rejected"} by {s.decidedBy}
            </span>
          ) : null}
        </div>
      </div>
    </header>
  );
}
