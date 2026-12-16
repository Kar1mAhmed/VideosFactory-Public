// The Compatibility & Monetization Gate: every rule the four target platforms
// apply to a short vertical video, as pure functions. The worker runs the
// checks when a video enters review; the website shows the verdict card.
//
// The logic is here; the levels, numbers, messages and sources come from the
// rules registry (platform-rules.ts holds the code defaults, the platform_rules
// table the values a person approved). When a platform changes a limit, the
// weekly watcher proposes a new row and the owner approves it on the Rules page:
// no deploy. Change this file only when a rule needs new logic.
import { type RuleBook, fillMessage, ruleBook } from "./platform-rules";

export type Platform = "youtube" | "tiktok" | "instagram" | "facebook";
export const PLATFORMS: Platform[] = ["youtube", "tiktok", "instagram", "facebook"];

export const PLATFORM_LABELS: Record<Platform, string> = { youtube: "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook" };

export type Verdict = "pass" | "warn" | "fail" | "info";
export const VERDICT_ORDER: Verdict[] = ["pass", "info", "warn", "fail"];

// What the gate knows about a finished video. The worker fills this in from
// the videos row and its context; nothing here touches the database.
export interface VideoFacts {
  durationMs: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  sizeBytes: number | null;
  contentType: string | null;
  hasFile: boolean;
  // A voiceover means a synthetic human-sounding voice: the AI-label rules on
  // every platform apply.
  syntheticVoice: boolean;
  // The project's style is marked realistic (real photos or video, AI footage
  // or people, a cloned or realistic voice). Motion graphics: false.
  photorealistic: boolean;
  // Sounds used that are not from the licensed library.
  unlicensedSounds: boolean;
  // Highest word-overlap (0..1) between this script and the project's recent
  // scripts. YouTube's inauthentic-content policy is the factory's main risk.
  recentOverlap: number;
  // How many videos this project already published/registered today.
  videosToday: number;
}

export interface Finding {
  /** The rule id in the registry (YT-M2), or "no-file" for the one check that is not a platform rule. */
  rule: string;
  level: "warn" | "fail" | "info";
  message: string;
  /** The official page the rule comes from. Missing on findings stored before the registry. */
  source?: string | null;
}

export interface PlatformCheck {
  platform: Platform;
  verdict: Verdict;
  findings: Finding[];
}

/**
 * The gate's AI-label decision, the one the publishers send (YouTube
 * containsSyntheticMedia, TikTok is_aigc, Meta is_ai_generated): on when the
 * video has a synthetic human-sounding voice or its style is realistic.
 */
export const needsAiLabel = (f: Pick<VideoFacts, "syntheticVoice" | "photorealistic">): boolean => f.syntheticVoice || f.photorealistic;

const secs = (ms: number | null) => (ms == null ? null : ms / 1000);
const ratio = (w: number | null, h: number | null) => (w && h ? w / h : null);
const MB = 1024 * 1024;

// How close a script is to one recent script: shared meaningful words over all
// words. Same words in a different order still reads as templated.
export function scriptOverlap(a: string, b: string): number {
  const words = (s: string) =>
    new Set(
      s
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((w) => w.length > 3),
    );
  const wa = words(a);
  const wb = words(b);
  if (!wa.size || !wb.size) return 0;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / Math.min(wa.size, wb.size);
}

const PREFIX: Record<Platform, string> = { youtube: "YT", tiktok: "TT", instagram: "IG", facebook: "FB" };
const AI_LABEL_RULE: Record<Platform, string> = { youtube: "YT-P1", tiktok: "TT-P2", instagram: "IG-P3", facebook: "FB-P3" };
const ACCOUNT_RULE: Record<Platform, string> = { youtube: "YT-A1", tiktok: "TT-A2", instagram: "IG-A3", facebook: "FB-A4" };

/** One platform's run: reads rules from the book and collects what they find. */
class Run {
  readonly findings: Finding[] = [];
  constructor(
    readonly platform: Platform,
    readonly book: RuleBook,
  ) {}

  /** The params of a rule that is on, or null when the rule is switched off. */
  params(id: string): Record<string, number> | null {
    const r = this.book(id);
    return r.on ? r.params : null;
  }

  /** Records a finding of a rule that is on, its message filled from its params and `values`. */
  hit(id: string, values: Record<string, string | number> = {}): void {
    const r = this.book(id);
    if (!r.on) return;
    this.findings.push({ rule: id, level: r.level, message: fillMessage(r.message, { ...r.params, ...values }), source: r.sourceUrl || null });
  }

  /** Rule ids of this platform: `T1` is `YT-T1` on YouTube. */
  id(suffix: string): string {
    return `${PREFIX[this.platform]}-${suffix}`;
  }
}

// The frame, file format and frame rate: the same checks on every platform.
function formatChecks(run: Run, f: VideoFacts): void {
  const r = ratio(f.width, f.height);
  // 9:16 = 0.5625, square = 1.
  if (r != null && r > 1.38) run.hit(run.id("T1"));
  else if (r != null && r >= 0.62) run.hit(run.id("T1S"));
  if (f.contentType && !["video/mp4", "video/quicktime"].includes(f.contentType.split(";")[0])) run.hit(run.id("T3"), { type: f.contentType });
  const fps = run.params(run.id("T3F"));
  if (fps && f.fps != null && (f.fps < fps.minFps || f.fps > fps.maxFps)) run.hit(run.id("T3F"), { fps: f.fps });
}

// The AI label and licensed sound: the same policy on every platform, worded per platform.
function policyChecks(run: Run, f: VideoFacts): void {
  if (needsAiLabel(f)) {
    const why = [f.photorealistic ? "photorealistic scenes" : "", f.syntheticVoice ? "a synthetic human-sounding voice" : ""].filter(Boolean).join(" and ");
    run.hit(AI_LABEL_RULE[run.platform], { why });
  }
  if (f.unlicensedSounds) run.hit(run.id("P4"));
}

// Each platform's own limits, run between the format and the policy checks.
const LIMIT_CHECKS: Record<Platform, (run: Run, f: VideoFacts) => void> = {
  youtube(run, f) {
    const s = secs(f.durationMs);
    const length = run.params("YT-T4");
    if (length && s != null && s > length.maxSeconds) run.hit("YT-T4", { seconds: Math.round(s) });
    const res = run.params("YT-T2");
    if (res && f.width != null && f.width > res.maxWidth) run.hit("YT-T2");
  },
  tiktok(run, f) {
    const s = secs(f.durationMs);
    const rewards = run.params("TT-M1");
    if (rewards && s != null && s < rewards.minSeconds) run.hit("TT-M1");
    const length = run.params("TT-T4");
    if (length && s != null && s > length.maxSeconds) run.hit("TT-T4", { maxMinutes: Math.round(length.maxSeconds / 60) });
    const size = run.params("TT-T8");
    if (size && f.sizeBytes != null && f.sizeBytes > size.maxMb * MB) run.hit("TT-T8");
  },
  instagram(run, f) {
    const s = secs(f.durationMs);
    const min = run.params("IG-T6MIN");
    if (min && s != null && s < min.minSeconds) run.hit("IG-T6MIN");
    const apiMax = run.params("IG-T6MAX");
    const long = run.params("IG-T6");
    const overApi = apiMax != null && s != null && s > apiMax.maxSeconds;
    if (long && s != null && s > long.maxSeconds && !overApi) run.hit("IG-T6");
    if (overApi) run.hit("IG-T6MAX");
    const size = run.params("IG-T7");
    if (size && f.sizeBytes != null && f.sizeBytes > size.maxMb * MB) run.hit("IG-T7");
    const width = run.params("IG-T10");
    if (width && f.width != null && f.width > width.maxWidth) run.hit("IG-T10");
  },
  facebook(run, f) {
    const s = secs(f.durationMs);
    const reel = run.params("FB-T5");
    if (reel && s != null && (s < reel.minSeconds || s > reel.maxSeconds)) run.hit("FB-T5");
    const width = run.params("FB-T9");
    if (width && f.width != null && f.width < width.minWidth) run.hit("FB-T9");
  },
};

// YouTube's channel-level monetization risks: originality and daily volume.
function monetizationChecks(run: Run, f: VideoFacts): void {
  if (run.platform !== "youtube") return;
  const orig = run.params("YT-M2");
  if (orig && f.recentOverlap >= orig.maxOverlap) run.hit("YT-M2");
  const volume = run.params("YT-M3");
  if (volume && f.videosToday >= volume.warnAtCount) run.hit("YT-M3", { count: f.videosToday });
}

const DEFAULT_BOOK = ruleBook();

/**
 * Runs one platform's rules. `book` is the registry (ruleBook over the table's
 * rows); without it the code defaults apply. The account line is INFO and
 * comes last: a compliant video still earns nothing on a channel that is not
 * in a program.
 */
export function checkPlatform(platform: Platform, f: VideoFacts, book: RuleBook = DEFAULT_BOOK): PlatformCheck {
  const run = new Run(platform, book);
  formatChecks(run, f);
  LIMIT_CHECKS[platform](run, f);
  policyChecks(run, f);
  monetizationChecks(run, f);
  if (!f.hasFile) run.findings.push({ rule: "no-file", level: "fail", message: "The file has not been uploaded yet.", source: null });
  run.hit(ACCOUNT_RULE[platform]);
  const { findings } = run;
  const verdict: Verdict = findings.some((x) => x.level === "fail") ? "fail" : findings.some((x) => x.level === "warn") ? "warn" : "pass";
  return { platform, verdict, findings };
}

export function checkAll(f: VideoFacts, book: RuleBook = DEFAULT_BOOK): PlatformCheck[] {
  return PLATFORMS.map((p) => checkPlatform(p, f, book));
}
