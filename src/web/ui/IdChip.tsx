// An id a person has to say out loud (a project ID, a source id), shown as a quiet mono chip that
// copies itself on click (DESIGN.md: "Ids a person has to say out loud are shown as a copy chip").
import { useCopy } from "../lib/hooks";
import { Icon } from "./Icon";

export interface IdChipProps {
  /** The id itself, shown and copied. */
  value: string;
  /** A short name before it ("Project ID"). */
  label?: string;
  /** Tooltip: what else the id can be given as. */
  title?: string;
}

export function IdChip({ value, label, title }: IdChipProps) {
  const [done, copy] = useCopy();

  return (
    <button type="button" className="id-chip" title={title ?? `Copy ${value}`} aria-label={`${label ?? "Id"} ${value}. Copy`} onClick={() => void copy(value)}>
      {label ? <span className="id-chip-label">{label}</span> : null}
      <code className="id-chip-value">{value}</code>
      <span className={`id-chip-copy${done ? " done" : ""}`} aria-live="polite">
        <Icon name={done ? "check" : "copy"} size={13} strokeWidth={2.2} />
        {done ? "Copied" : <span className="sr">Copy</span>}
      </span>
    </button>
  );
}
