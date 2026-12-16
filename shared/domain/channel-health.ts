// Channel health (docs/platforms/FRAMEWORK.md, part 5): is a channel drifting into a strike, a
// demonetization or a reach penalty? Pure rules: the Worker gathers the facts for each channel,
// these decide green, amber or red and say why. The dashboard and get_channel_health show the
// same reasons.
import { type Platform, scriptOverlap } from "./platforms";

/** How a platform pays our Egypt-based channels (2026-12, docs/platforms/rules-matrix.md §4). */
export type PayoutMode = "program" | "invite" | "reach_only";
export const PAYOUT: Record<Platform, PayoutMode> = {
  // YPP is open to Egypt (payout threshold EGP 5,000).
  youtube: "program",
  // Content Monetization is invite-only; Egypt is on the country list.
  facebook: "invite",
  // Creator Rewards excludes Egypt and MENA; Instagram has no per-view pay for Egypt.
  tiktok: "reach_only",
  instagram: "reach_only",
};

export const HEALTH_STATUSES = ["green", "amber", "red"] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

/** Where a channel stands with the platform's pay programme, set by hand (no API reports it). */
export const MONETIZATION_STATES = ["unknown", "not_eligible", "eligible", "applied", "monetized", "suspended"] as const;
export type MonetizationState = (typeof MONETIZATION_STATES)[number];

export const INCIDENT_KINDS = ["strike", "warning"] as const;
export type IncidentKind = (typeof INCIDENT_KINDS)[number];

/** Uploads a day a channel takes unless a person sets its own limit. The week's limit is 7 times it. */
export const DEFAULT_DAILY_LIMIT: Record<Platform, number> = { youtube: 2, tiktok: 3, instagram: 3, facebook: 3 };
export const MAX_DAILY_LIMIT = 50;

/** How many of the channel's newest posted videos the originality score reads. */
export const ORIGINALITY_WINDOW = 10;
/** How many of the channel's newest posted videos the WARN share reads. */
export const WARN_SHARE_WINDOW = 30;
/** A strike or warning counts for this many days after its date (YouTube's strikes expire after 90). */
export const INCIDENT_DAYS = 90;

// The thresholds. 0.6 is the gate's own overlap warning (rule M2): a channel whose videos average
// that is a template with the words swapped.
export const OVERLAP_AMBER = 0.4;
export const OVERLAP_RED = 0.6;
export const WARN_SHARE_AMBER = 0.25;
export const WARN_SHARE_RED = 0.5;
/** Below this many posted videos the WARN share says too little to colour a channel. */
export const WARN_SHARE_MIN_VIDEOS = 4;

/** Average, over the given scripts, of each one's highest overlap with any other. Null below two. */
export function averageOverlap(scripts: string[]): number | null {
  if (scripts.length < 2) return null;
  let total = 0;
  for (let i = 0; i < scripts.length; i++) {
    let best = 0;
    for (let j = 0; j < scripts.length; j++) if (i !== j) best = Math.max(best, scriptOverlap(scripts[i], scripts[j]));
    total += best;
  }
  return total / scripts.length;
}

/** The daily and weekly upload limits of a channel: its own, or the platform's default. */
export function paceLimits(platform: Platform, own: number | null): { daily: number; weekly: number } {
  const daily = own ?? DEFAULT_DAILY_LIMIT[platform];
  return { daily, weekly: daily * 7 };
}

/** Is an incident still counting on `today` (YYYY-MM-DD)? Not resolved, and within INCIDENT_DAYS of its date. */
export function incidentActive(i: { happenedOn: string; resolvedAt: string | null }, today: string): boolean {
  if (i.resolvedAt) return false;
  const age = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${i.happenedOn}T00:00:00Z`)) / 86_400_000;
  return age < INCIDENT_DAYS;
}

export interface HealthFacts {
  platform: Platform;
  /** The connection: "error" means the token needs attention. */
  connection: "pending" | "connected" | "error" | "revoked";
  monetization: MonetizationState;
  activeStrikes: number;
  activeWarnings: number;
  uploads24h: number;
  uploads7d: number;
  dailyLimit: number | null;
  /** averageOverlap() of the newest posted scripts; null with fewer than two. */
  overlap: number | null;
  /** Posted videos read for the WARN share, and how many of them had a WARN verdict. */
  published: number;
  warned: number;
}

export interface HealthResult {
  status: HealthStatus;
  /** Why, worst first. A green channel has one line saying all is within limits. */
  reasons: string[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export function evaluateHealth(f: HealthFacts): HealthResult {
  const red: string[] = [];
  const amber: string[] = [];
  const { daily, weekly } = paceLimits(f.platform, f.dailyLimit);

  if (f.activeStrikes > 0) red.push(`${plural(f.activeStrikes, "active strike")}: another one can close the channel.`);
  if (f.monetization === "suspended") red.push("Monetization is suspended on this channel.");
  if (f.uploads7d > weekly) red.push(`${f.uploads7d} uploads in 7 days, over the week's limit of ${weekly}: slow down.`);
  if (f.overlap != null && f.overlap >= OVERLAP_RED) red.push(`Scripts overlap ${pct(f.overlap)} on average: this reads as a template (inauthentic content).`);
  const share = f.published >= WARN_SHARE_MIN_VIDEOS ? f.warned / f.published : null;
  if (share != null && share >= WARN_SHARE_RED) red.push(`${pct(share)} of posted videos went out with WARN verdicts.`);

  if (f.activeWarnings > 0) amber.push(`${plural(f.activeWarnings, "policy warning")} in the last ${INCIDENT_DAYS} days.`);
  if (f.uploads24h > daily) amber.push(`${f.uploads24h} uploads in 24 hours, over the limit of ${daily} a day.`);
  if (f.overlap != null && f.overlap >= OVERLAP_AMBER && f.overlap < OVERLAP_RED)
    amber.push(`Scripts overlap ${pct(f.overlap)} on average: vary hooks and structure.`);
  if (share != null && share >= WARN_SHARE_AMBER && share < WARN_SHARE_RED) amber.push(`${pct(share)} of posted videos went out with WARN verdicts.`);
  if (f.connection === "error") amber.push("The connection needs attention: reconnect the channel.");

  if (red.length) return { status: "red", reasons: [...red, ...amber] };
  if (amber.length) return { status: "amber", reasons: amber };
  return { status: "green", reasons: ["No strikes, pace within limits, scripts varied."] };
}
