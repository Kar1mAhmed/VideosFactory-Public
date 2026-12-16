// Pure rules of Modal usage: turns what an account's app reports (dollars, this month) into the numbers a credit
// check stores (US cents, so they stay whole), and says when the month's credit starts over.
import type { ModalUsage } from "../../integrations/modal";

/** What one check of a key found, in the units its service counts (credits, or cents for Modal), or why it could not read. */
export interface CreditReading {
  plan: string;
  /** ElevenLabs: its subscription status. Modal: "observed" or "assumed" (see ModalUsage.source). */
  status: string;
  used: number;
  quota: number;
  resetsAt: string | null;
  renewsAt: string | null;
}

/** Modal's credit starts over on the 1st of each month (UTC), the billing cycle of the workspace summary. */
export function nextMonthStart(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
}

const cents = (usd: number) => Math.round(usd * 100);

/** A Modal account's reading, or the error that stands in for it. `used` may exceed `quota` when the credit is used up and Modal bills the rest. */
export function modalReading(usage: ModalUsage | { error: string }, now: Date): CreditReading | { error: string } {
  if ("error" in usage) return usage;
  return {
    plan: "",
    status: usage.source,
    used: Math.max(0, cents(usage.spentUsd)),
    quota: Math.max(0, cents(usage.creditUsd)),
    resetsAt: nextMonthStart(now),
    renewsAt: null,
  };
}
