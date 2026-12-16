// Pure rules of key credits: how a key stands (ok, low, out, flagged...), the day it runs out at
// this period's pace, when a reported problem clears by itself, and which key to use instead when
// a project's key cannot cover a job. One credit is about one character of text for ElevenLabs.
// A Modal account's monthly credit is tracked the same way, in US cents (so the numbers stay whole).
import type { CreditLevel, CreditUnit, KeyCreditView, KeyFlag } from "../../../../shared/contracts/settings";

/** Fewer credits than this left: the key is out (not enough for one short voiceover). */
export const OUT_BELOW = 500;
/** Fewer credits than this left: the key is low (about three voiceovers). */
export const LOW_BELOW = 3000;

/**
 * What a stored number means for each kind of key. ElevenLabs: credits. Modal: cents of the monthly credit; an account with
 * under $1 left takes no jobs (integrations/modal.ts MIN_CREDIT_USD), and under $5 is low (a batch of footage costs a few dollars).
 */
export const SCALES: Record<CreditUnit, { outBelow: number; lowBelow: number; perUnit: number }> = {
  credits: { outBelow: OUT_BELOW, lowBelow: LOW_BELOW, perUnit: 1 },
  usd: { outBelow: 100, lowBelow: 500, perUnit: 100 },
};

/** The services whose keys report credit: ElevenLabs (credits) and Modal (the account's monthly dollars). */
export const TRACKED = ["elevenlabs", "modal"] as const;
export const tracksCredit = (row: { provider: string }) => (TRACKED as readonly string[]).includes(row.provider);

/** The unit a service's checks are stored in. */
export const unitOf = (provider: string): CreditUnit => (provider === "modal" ? "usd" : "credits");
/** A check older than this is shown as stale. */
export const STALE_HOURS = 12;
/** What a session plans to generate when it does not say: one voiceover with retakes. */
export const DEFAULT_NEED = 2000;
/** How long check history is kept. */
export const HISTORY_DAYS = 90;

export const FLAG_LABELS: Record<KeyFlag, string> = {
  out_of_credits: "Out of credits",
  blocked: "Blocked by ElevenLabs",
  refused: "Key refused",
  other: "Problem reported",
};

/** The latest check of a key, as the repo stores it. */
export interface CreditCheck {
  checked_at: string;
  ok: number;
  plan: string;
  used: number | null;
  quota: number | null;
  resets_at: string | null;
  renews_at: string | null;
  error: string;
  /** Modal: "observed" or "assumed" (whether the size of the monthly credit was read or taken from the deploy setting). */
  status?: string;
}

/** A reported problem, as stored on the key. */
export interface KeyFlagState {
  flag: string;
  flag_note: string;
  flag_by_name: string;
  flag_left: number | null;
  flagged_at: string | null;
}

const isFlag = (v: string): v is KeyFlag => v in FLAG_LABELS;

const leftOf = (c: CreditCheck | null): number | null => (c?.ok && c.quota != null && c.used != null ? Math.max(0, c.quota - c.used) : null);

/** The start of the period that ends at `resetsAt` (one month earlier). */
function periodStart(resetsAt: string): Date {
  const d = new Date(resetsAt);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d;
}

/**
 * At the pace used so far this period, the day the credits run out, or null when they last until
 * the reset (or there is too little to tell: under a day into the period, nothing used).
 */
export function runsOutAt(c: CreditCheck | null, now: Date, unit: CreditUnit = "credits"): string | null {
  const left = leftOf(c);
  // Already out: the level says it; a run-out day would only repeat it.
  if (!c?.resets_at || left == null || !c.used || left < SCALES[unit].outBelow) return null;
  const start = periodStart(c.resets_at).getTime();
  const elapsedDays = (now.getTime() - start) / 86_400_000;
  if (elapsedDays < 1) return null;
  const perDay = c.used / elapsedDays;
  const out = now.getTime() + (left / perDay) * 86_400_000;
  return out < new Date(c.resets_at).getTime() ? new Date(out).toISOString() : null;
}

export function creditLevel(c: CreditCheck | null, f: KeyFlagState, unit: CreditUnit = "credits"): CreditLevel {
  if (f.flag) return "flagged";
  if (!c) return "unknown";
  if (!c.ok) return "error";
  const left = leftOf(c) ?? 0;
  if (left < SCALES[unit].outBelow) return "out";
  if (left < SCALES[unit].lowBelow) return "low";
  return "ok";
}

const n = (v: number) => v.toLocaleString("en-US");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

const usd = (v: number) => `$${v.toFixed(2)}`;

export function creditView(c: CreditCheck | null, f: KeyFlagState, now: Date, unit: CreditUnit = "credits"): KeyCreditView {
  const per = SCALES[unit].perUnit;
  const scaled = (v: number | null) => (v == null ? null : v / per);
  const left = leftOf(c);
  const level = creditLevel(c, f, unit);
  const flag = f.flag && isFlag(f.flag) ? { problem: f.flag, note: f.flag_note, byName: f.flag_by_name, at: f.flagged_at ?? "" } : null;
  const summary = !c
    ? "Not checked yet"
    : !c.ok
      ? `Check failed: ${c.error.replace(/\.$/, "")}`
      : unit === "usd"
        ? `${usd((left ?? 0) / per)} of ${usd((c.quota ?? 0) / per)} credit left`
        : `${n(left ?? 0)} of ${n(c.quota ?? 0)} credits left`;
  return {
    level,
    unit,
    assumed: unit === "usd" && Boolean(c?.ok) && c?.status !== "observed",
    summary,
    plan: c?.plan ?? "",
    used: c?.ok ? scaled(c.used) : null,
    quota: c?.ok ? scaled(c.quota) : null,
    left: scaled(left),
    resetsAt: c?.ok ? c.resets_at : null,
    renewsAt: c?.ok ? c.renews_at : null,
    runsOutAt: runsOutAt(c, now, unit),
    checkedAt: c?.checked_at ?? null,
    stale: c ? now.getTime() - new Date(c.checked_at).getTime() > STALE_HOURS * 3_600_000 : false,
    error: c && !c.ok ? c.error : "",
    flag,
  };
}

/** One line for Claude about a key's credit: what is left, when it resets, and any problem. */
export function creditLine(v: KeyCreditView): string {
  const parts = [v.summary];
  if (v.plan) parts.push(`${v.plan} plan`);
  if (v.resetsAt) parts.push(`resets ${day(v.resetsAt)}`);
  if (v.renewsAt) parts.push(`renews ${day(v.renewsAt)}`);
  if (v.runsOutAt) parts.push(`at this pace runs out about ${day(v.runsOutAt)}`);
  if (v.flag) parts.push(`**${FLAG_LABELS[v.flag.problem]}** (reported by ${v.flag.byName}${v.flag.note ? `: ${v.flag.note}` : ""})`);
  else if (v.level === "out") parts.push("**out of credits**");
  else if (v.level === "low") parts.push("**low**");
  return parts.join(" · ");
}

/**
 * Whether a fresh, successful check clears a reported problem: "out of credits" clears once the
 * credits came back (a reset or a bigger plan: 1,000 more left than when it was reported, and
 * above the out line); "refused" clears when the key reads its account again. "blocked" and
 * "other" stay until a person clears them, since the credit numbers cannot show them gone.
 */
export function flagClears(f: KeyFlagState, c: CreditCheck): boolean {
  if (!f.flag || !c.ok) return false;
  const left = leftOf(c) ?? 0;
  if (f.flag === "out_of_credits") return left >= OUT_BELOW && left >= (f.flag_left ?? 0) + 1000;
  if (f.flag === "refused") return true;
  return false;
}

/**
 * Whether a key can take a job of `need` credits, by its latest known state. A key that could not
 * be checked counts as able: the session may still reach ElevenLabs, and finds out on the first call.
 */
export const covers = (v: KeyCreditView, need: number): boolean => v.level !== "flagged" && (v.left == null || v.left >= need);

/** The key with the most credits left that covers `need`, other than `except`; null when none. */
export function suggestKey<T extends { id: string; credit: KeyCreditView }>(keys: T[], need: number, except: string): T | null {
  const fit = keys.filter((k) => k.id !== except && k.credit.left != null && covers(k.credit, need));
  return fit.sort((a, b) => (b.credit.left ?? 0) - (a.credit.left ?? 0))[0] ?? null;
}
