// How much of something is left, as a bar (credits left of a quota). The bar backs up a written
// number next to it and never stands alone; `tone` colours the fill like StatusChip.
import type { StatusTone } from "./StatusChip";

export interface MeterProps {
  /** 0 to 1: the part of the bar that is filled. */
  value: number;
  tone?: StatusTone;
  /** What the bar measures, read by screen readers ("Credits left"). */
  label: string;
  /** The value as words for screen readers ("114 of 40,000"). */
  valueText?: string;
  className?: string;
}

export function Meter({ value, tone = "ink", label, valueText, className }: MeterProps) {
  const v = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
  return (
    <span
      className={["meter", `tone-${tone}`, className].filter(Boolean).join(" ")}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(v * 100)}
      aria-valuetext={valueText}
    >
      <span className="meter-fill" style={{ width: `${v * 100}%` }} />
    </span>
  );
}
