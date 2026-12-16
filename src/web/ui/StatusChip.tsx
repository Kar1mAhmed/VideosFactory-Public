// A status: a coloured dot and a word ("Active", "In review"), or a filled chip. The colour backs up
// the word and never stands alone.
import type { ReactNode } from "react";

export type StatusTone = "ok" | "warn" | "danger" | "info" | "ink" | "neutral";

export interface StatusChipProps {
  tone: StatusTone;
  children: ReactNode;
  /** dot (default): dot and word, for tables and headers · chip: a filled chip, for cards. */
  variant?: "dot" | "chip";
  className?: string;
}

const CHIP: Record<StatusTone, string> = { ok: "ok", warn: "warn", danger: "danger", info: "info", ink: "ink", neutral: "soft" };

export function StatusChip({ tone, children, variant = "dot", className }: StatusChipProps) {
  const cls = variant === "chip" ? `chip ${CHIP[tone]}` : `status tone-${tone}`;
  return <span className={className ? `${cls} ${className}` : cls}>{children}</span>;
}
