// The words and tones for key credits: the level a key is at and the problems people report.
import type { CreditLevel, KeyFlag } from "../../../../shared/contracts/settings";
import type { StatusTone } from "../../ui";

export const LEVEL_LABEL: Record<CreditLevel, string> = {
  flagged: "Flagged",
  error: "Check failed",
  out: "Out of credits",
  low: "Low",
  ok: "Enough credits",
  unknown: "Not checked",
};

/** A Modal account's levels, in the words of dollars of monthly credit. */
export const MODAL_LEVEL_LABEL: Record<CreditLevel, string> = {
  ...LEVEL_LABEL,
  error: "Usage unreadable",
  out: "Out of credit",
  ok: "Enough credit",
};

export const LEVEL_TONE: Record<CreditLevel, StatusTone> = { flagged: "danger", error: "danger", out: "danger", low: "warn", ok: "ok", unknown: "neutral" };

export const FLAG_LABEL: Record<KeyFlag, string> = {
  out_of_credits: "Out of credits",
  blocked: "Blocked by ElevenLabs",
  refused: "Key refused",
  other: "Other problem",
};
