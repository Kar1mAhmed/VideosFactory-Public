// One headline number: label, value, a note, and an optional change against the previous period.
// `headline` fills it with sun yellow (it stays light in the dark theme: tokens.css).
import { percent } from "../../../lib/format";

export interface KpiProps {
  label: string;
  value: string;
  note?: string;
  /** Change in % against the previous period. */
  delta?: number | null;
  headline?: boolean;
}

export function Kpi({ label, value, note, delta, headline }: KpiProps) {
  const shown = delta != null && Number.isFinite(delta);
  const direction = !shown || delta === 0 ? "" : delta > 0 ? "up" : "down";
  return (
    <div className={`an-kpi${headline ? " an-kpi-headline" : ""}`} data-theme={headline ? "light" : undefined}>
      <span className="an-kpi-label">{label}</span>
      <span className="an-kpi-value">{value}</span>
      <span className="an-kpi-note">
        {shown ? (
          <span className={`an-delta ${direction}`}>
            <span aria-hidden="true">{direction === "up" ? "▲" : direction === "down" ? "▼" : "•"}</span>
            <span className="sr">{direction === "up" ? "Up" : direction === "down" ? "Down" : "No change"}</span> {percent(Math.abs(delta))}
          </span>
        ) : null}
        {note}
      </span>
    </div>
  );
}
