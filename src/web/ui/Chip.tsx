// A small label for a fact ("Arabic", "v3", "Always use"). For a status, use StatusChip.
// `tone` is its colour (the kit's one word for colour meaning, as on StatusChip, Menu items and
// toasts); `size` xs is the compact chip laid over a thumbnail.
import type { HTMLAttributes, ReactNode } from "react";

export type ChipTone = "paper" | "ink" | "soft" | "line" | "ok" | "warn" | "danger" | "info" | "sun";
/** @deprecated The old name of ChipTone, with the old words "dark" (ink) and "bad" (danger). */
export type ChipVariant = ChipTone | "dark" | "bad";

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
  /** @deprecated Use `tone`. */
  variant?: ChipVariant;
  size?: "md" | "xs";
  children: ReactNode;
}

const OLD: Partial<Record<ChipVariant, ChipTone>> = { dark: "ink", bad: "danger" };

export function Chip({ tone, variant, size = "md", className, children, ...rest }: ChipProps) {
  const t = tone ?? (variant ? (OLD[variant] ?? (variant as ChipTone)) : "paper");
  return (
    <span className={["chip", t !== "paper" && t, size === "xs" && "xs", className].filter(Boolean).join(" ")} {...rest}>
      {children}
    </span>
  );
}
