// How a script's status reads, which filters the review list offers, and the speaking pace used to
// estimate a script's length.
import type { ScriptStatus } from "../../../../shared/contracts/scripts";
import type { StatusTone } from "../../ui";

export const STATUS_LABEL: Record<ScriptStatus, string> = {
  review: "To review",
  changes: "Changes asked",
  approved: "Approved",
  produced: "Produced",
  rejected: "Rejected",
};
export const STATUS_TONE: Record<ScriptStatus, StatusTone> = { review: "warn", changes: "warn", approved: "ok", produced: "ink", rejected: "neutral" };

export type ScriptFilter = "all" | ScriptStatus;
export const FILTERS: ScriptFilter[] = ["review", "changes", "approved", "produced", "rejected", "all"];
export const isScriptFilter = (v: string): v is ScriptFilter => (FILTERS as string[]).includes(v);

/** About this many words are spoken a second. */
export const WORDS_PER_SECOND = 2.6;

/** A person can approve or reject a script that waits for review or has changes asked. */
export const isDecidable = (status: ScriptStatus) => status === "review" || status === "changes";

export type StatusCounts = Record<ScriptFilter, number>;

export function countScripts(list: { status: ScriptStatus }[]): StatusCounts {
  const c: StatusCounts = { all: list.length, review: 0, changes: 0, approved: 0, produced: 0, rejected: 0 };
  for (const s of list) c[s.status] += 1;
  return c;
}
