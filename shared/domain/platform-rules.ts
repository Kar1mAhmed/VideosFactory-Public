// The rules registry (docs/platforms/FRAMEWORK.md, part 1): every rule the gate applies, with the
// level, numbers and message it uses and the official page it comes from. The check *logic* lives in
// platforms.ts; the values here are the code defaults. The platform_rules table (migration 0033)
// starts as a copy of them, and a person edits or approves rows there without a deploy. A rule with
// no row in the table falls back to the default below.
//
// Ids follow docs/platforms/rules-matrix.md with a platform prefix: YT-T4 is matrix rule T4 on
// YouTube. A letter suffix (T1S, T3F, T6MIN) is a second check under the same matrix rule.

export const RULE_PLATFORMS = ["youtube", "tiktok", "instagram", "facebook", "all"] as const;
export type RulePlatform = (typeof RULE_PLATFORMS)[number];

export const RULE_KINDS = ["technical", "policy", "monetization", "account"] as const;
export type RuleKind = (typeof RULE_KINDS)[number];

export const RULE_LEVELS = ["fail", "warn", "info"] as const;
export type RuleLevel = (typeof RULE_LEVELS)[number];

/**
 * active: the gate uses it. proposed: written by the weekly watcher (or a person), waiting for
 * approval; the gate ignores it. retired: switched off, or replaced by a newer approved row.
 * rejected: a proposal a person turned down, kept for the record.
 */
export const RULE_STATUSES = ["active", "proposed", "retired", "rejected"] as const;
export type RuleStatus = (typeof RULE_STATUSES)[number];

/** The numbers a check reads. Only numbers: a text or a list stays in code. */
export type RuleParams = Record<string, number>;

/** A rule as the code knows it. */
export interface RuleDefault {
  id: string;
  platform: RulePlatform;
  kind: RuleKind;
  level: RuleLevel;
  /** A short name for the Rules page. */
  title: string;
  params: RuleParams;
  /** What the reviewer sees. `{name}` is replaced by a param or by a value the check measured. */
  message: string;
  sourceUrl: string;
  /** The exact sentence on the source page, short, so the watcher can tell when it changes. Empty until confirmed. */
  sourceQuote: string;
}

/** A rule after the table is applied: what the gate runs. */
export interface EffectiveRule {
  id: string;
  on: boolean;
  level: RuleLevel;
  params: RuleParams;
  message: string;
  sourceUrl: string;
}

/** The fields of a table row the gate reads. */
export interface RuleSetting {
  id: string;
  status: RuleStatus;
  level: RuleLevel;
  params: RuleParams;
  message: string;
  sourceUrl: string;
}

/** Days after which an unconfirmed rule is shown as stale. */
export const RULE_STALE_DAYS = 45;

export const isRuleStale = (verifiedAt: string | null, now: Date): boolean =>
  !verifiedAt || now.getTime() - new Date(verifiedAt).getTime() > RULE_STALE_DAYS * 24 * 60 * 60 * 1000;

// ---------------- sources (docs/platforms/*.md) ----------------

const YT_SHORTS_LENGTH = "https://support.google.com/youtube/answer/15424877";
const YT_SHORTS_BASICS = "https://support.google.com/youtube/answer/10059070";
const YT_UPLOAD = "https://developers.google.com/youtube/v3/guides/uploading_a_video";
const YT_DISCLOSURE = "https://support.google.com/youtube/answer/14328491";
const YT_MONETIZATION = "https://support.google.com/youtube/answer/1311392";
const YT_YPP = "https://support.google.com/youtube/answer/72851";
const TT_DIRECT_POST = "https://developers.tiktok.com/doc/content-posting-api-reference-direct-post";
const TT_AIGC = "https://newsroom.tiktok.com/en-us/more-ways-to-spot-shape-and-understand-ai-generated-content";
const TT_SHARING = "https://developers.tiktok.com/docs/en/content-sharing-guidelines";
const TT_REWARDS_VIDEO = "https://www.tiktok.com/creator-academy/article/monetization-creativity-program-video-eligible";
const TT_REWARDS_ELIGIBILITY = "https://www.tiktok.com/creator-academy/en/article/eligibility";
const IG_MEDIA = "https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media";
const META_AI_LABEL = "https://creators.facebook.com/blog/evolving-our-approach-to-labeling-ai-generated-content/";
const IG_BONUSES = "https://creators.instagram.com/bonuses";
const FB_REELS = "https://developers.facebook.com/documentation/video-api/guides/reels-publishing";
const FB_MONETIZATION = "https://creators.facebook.com/tools/facebook-content-monetization";

// ---------------- the defaults ----------------

type Prefix = "YT" | "TT" | "IG" | "FB";
const PREFIX: Record<Exclude<RulePlatform, "all">, Prefix> = { youtube: "YT", tiktok: "TT", instagram: "IG", facebook: "FB" };

/** The checks every platform runs: frame, file format, frame rate, AI label, licensed sound. */
function commonRules(
  platform: Exclude<RulePlatform, "all">,
  specs: string,
  square: string,
  aiLabel: Omit<RuleDefault, "id" | "platform" | "kind" | "level" | "title" | "params">,
): RuleDefault[] {
  const p = PREFIX[platform];
  const policy = (id: string, title: string, message: string, sourceUrl: string): RuleDefault => ({
    id: `${p}-${id}`,
    platform,
    kind: "policy",
    level: "warn",
    title,
    params: {},
    message,
    sourceUrl,
    sourceQuote: "",
  });
  return [
    {
      id: `${p}-T1`,
      platform,
      kind: "technical",
      level: "fail",
      title: "Vertical frame",
      params: {},
      message: "The frame is horizontal. Vertical 9:16 is required everywhere; YouTube would file it as a regular video.",
      sourceUrl: platform === "youtube" ? YT_SHORTS_LENGTH : specs,
      sourceQuote: "",
    },
    {
      id: `${p}-T1S`,
      platform,
      kind: "technical",
      level: "warn",
      title: "Square frame",
      params: {},
      message: square,
      sourceUrl: platform === "youtube" ? YT_SHORTS_LENGTH : specs,
      sourceQuote: "",
    },
    {
      id: `${p}-T3`,
      platform,
      kind: "technical",
      level: "fail",
      title: "File format",
      params: {},
      message: "The file is {type}; the platforms want MP4 (H.264/AAC).",
      sourceUrl: specs,
      sourceQuote: "",
    },
    {
      id: `${p}-T3F`,
      platform,
      kind: "technical",
      level: "fail",
      title: "Frame rate",
      params: { minFps: 23, maxFps: 60 },
      message: "{fps} fps is outside the {minFps}–{maxFps} range every platform accepts.",
      sourceUrl: specs,
      sourceQuote: "",
    },
    {
      ...policy(platform === "youtube" ? "P1" : platform === "tiktok" ? "P2" : "P3", "AI label", aiLabel.message, aiLabel.sourceUrl),
      sourceQuote: aiLabel.sourceQuote,
    },
    policy(
      "P4",
      "Licensed sound",
      platform === "youtube"
        ? "A sound is not from the licensed library. YouTube blocks Shorts over 1 minute that pick up a copyright claim."
        : platform === "tiktok"
          ? "A sound is not from the licensed library; use library sounds so the audio is clear on every platform."
          : "A sound is not from the licensed library.",
      platform === "youtube" ? YT_SHORTS_LENGTH : platform === "tiktok" ? TT_SHARING : platform === "instagram" ? IG_MEDIA : FB_REELS,
    ),
  ];
}

const account = (platform: Exclude<RulePlatform, "all">, id: string, message: string, sourceUrl: string): RuleDefault => ({
  id: `${PREFIX[platform]}-${id}`,
  platform,
  kind: "account",
  level: "info",
  title: "Earning on this platform",
  params: {},
  message,
  sourceUrl,
  sourceQuote: "",
});

export const DEFAULT_RULES: RuleDefault[] = [
  // ---- YouTube ----
  ...commonRules("youtube", YT_UPLOAD, "Square frame: accepted on YouTube as a Short; every other platform shows black bars or crops.", {
    message:
      "This video has {why}. Post it with the AI label on (status.containsSyntheticMedia), or it loses reach: YouTube requires disclosure of realistic synthetic content and can auto-label since May 2026.",
    sourceUrl: YT_DISCLOSURE,
    sourceQuote: "",
  }),
  {
    id: "YT-T2",
    platform: "youtube",
    kind: "technical",
    level: "fail",
    title: "Resolution cap",
    params: { maxWidth: 1920 },
    message: "Over 1080p: YouTube caps Shorts at 1080p and downscales anyway.",
    sourceUrl: YT_SHORTS_BASICS,
    sourceQuote: "You can upload Short videos with a maximum resolution of 1080p",
  },
  {
    id: "YT-T4",
    platform: "youtube",
    kind: "technical",
    level: "fail",
    title: "Short length",
    params: { maxSeconds: 180 },
    message: "At {seconds} s this is over 3 minutes: YouTube files it as a regular video, not a Short.",
    sourceUrl: YT_SHORTS_LENGTH,
    sourceQuote: "",
  },
  {
    id: "YT-M2",
    platform: "youtube",
    kind: "monetization",
    level: "warn",
    title: "Originality",
    params: { maxOverlap: 0.6 },
    message:
      "Very close to a recent script on this channel. YouTube's inauthentic-content policy names 'highly similar storyline templates' as a demonetization trigger; give this one a clearly different angle.",
    sourceUrl: YT_MONETIZATION,
    sourceQuote: "using a highly similar storyline template across multiple videos",
  },
  {
    id: "YT-M3",
    platform: "youtube",
    kind: "monetization",
    level: "warn",
    title: "Daily volume",
    params: { warnAtCount: 3 },
    message: "This is video {count} today for this channel. Daily mass output is itself a mass-production signal; keep the angle varied.",
    sourceUrl: YT_MONETIZATION,
    sourceQuote: "",
  },
  account(
    "youtube",
    "A1",
    "YouTube is the reliable revenue platform. Join the Partner Program (1,000 subscribers + 10 M Shorts views in 90 days, or 4,000 watch hours) to earn from Shorts.",
    YT_YPP,
  ),

  // ---- TikTok ----
  ...commonRules("tiktok", TT_DIRECT_POST, "Square frame: TikTok shows black bars. Vertical 9:16 fills the screen.", {
    message:
      "This video has {why}. Post it with the AI label on (post_info.is_aigc), or it loses reach: TikTok can remove or restrict unlabeled realistic AI content.",
    sourceUrl: TT_AIGC,
    sourceQuote: "",
  }),
  {
    id: "TT-T4",
    platform: "tiktok",
    kind: "technical",
    level: "fail",
    title: "Maximum length",
    params: { maxSeconds: 600 },
    message: "Over {maxMinutes} minutes: too long to post through the API.",
    sourceUrl: TT_DIRECT_POST,
    sourceQuote: "",
  },
  {
    id: "TT-T8",
    platform: "tiktok",
    kind: "technical",
    level: "fail",
    title: "File size",
    params: { maxMb: 4096 },
    message: "Over TikTok's 4 GB API upload cap.",
    sourceUrl: TT_DIRECT_POST,
    sourceQuote: "",
  },
  {
    id: "TT-M1",
    platform: "tiktok",
    kind: "monetization",
    level: "warn",
    title: "Creator Rewards length",
    params: { minSeconds: 61 },
    message: "Under 1 minute: the video posts fine but earns $0 in Creator Rewards. If this channel monetises on TikTok, ask for 61 seconds or more.",
    sourceUrl: TT_REWARDS_VIDEO,
    sourceQuote: "",
  },
  account(
    "tiktok",
    "A2",
    "Creator Rewards covers 8 countries (US, UK, DE, JP, KR, FR, MX, BR) and needs 10 k followers + 100 k views in 30 days. Outside those countries TikTok is reach only.",
    TT_REWARDS_ELIGIBILITY,
  ),

  // ---- Instagram ----
  ...commonRules("instagram", IG_MEDIA, "Square frame: letterboxed on Instagram. 9:16 fills the Reels tab.", {
    message:
      "This video has {why}. Post it with the AI label on (is_ai_generated), or it loses reach: since Dec 2026 Meta stops recommending unlabelled realistic AI content.",
    sourceUrl: META_AI_LABEL,
    sourceQuote: "",
  }),
  {
    id: "IG-T6MIN",
    platform: "instagram",
    kind: "technical",
    level: "fail",
    title: "Minimum length",
    params: { minSeconds: 3 },
    message: "A Reel must be at least 3 seconds.",
    sourceUrl: IG_MEDIA,
    sourceQuote: "",
  },
  {
    id: "IG-T6",
    platform: "instagram",
    kind: "technical",
    level: "warn",
    title: "Long Reel",
    params: { maxSeconds: 180 },
    message: "Over 3 minutes: the API accepts it (up to 15) but Instagram does not recommend long Reels to new audiences.",
    sourceUrl: IG_MEDIA,
    sourceQuote: "",
  },
  {
    id: "IG-T6MAX",
    platform: "instagram",
    kind: "technical",
    level: "fail",
    title: "API length cap",
    params: { maxSeconds: 900 },
    message: "Over 15 minutes: the API container refuses it.",
    sourceUrl: IG_MEDIA,
    sourceQuote: "",
  },
  {
    id: "IG-T7",
    platform: "instagram",
    kind: "technical",
    level: "fail",
    title: "File size",
    params: { maxMb: 300 },
    message: "Over Instagram's 300 MB Reel cap. Re-render at a lower bitrate to fit.",
    sourceUrl: IG_MEDIA,
    sourceQuote: "",
  },
  {
    id: "IG-T10",
    platform: "instagram",
    kind: "technical",
    level: "warn",
    title: "Width",
    params: { maxWidth: 1920 },
    message: "Wider than 1920 px; Instagram's Reels spec caps width there.",
    sourceUrl: IG_MEDIA,
    sourceQuote: "",
  },
  account(
    "instagram",
    "A3",
    "Instagram pays nothing per view. It grows the audience; revenue comes later from brand deals or crossposting into Facebook's program.",
    IG_BONUSES,
  ),

  // ---- Facebook ----
  ...commonRules("facebook", FB_REELS, "Square frame: cropped in the Reels feed. 9:16 fills it.", {
    message:
      "This video has {why}. Post it with the AI label on (is_ai_generated), or it loses reach: since Dec 2026 Meta stops recommending unlabelled realistic AI content.",
    sourceUrl: META_AI_LABEL,
    sourceQuote: "",
  }),
  {
    id: "FB-T5",
    platform: "facebook",
    kind: "technical",
    level: "warn",
    title: "Reel length",
    params: { minSeconds: 3, maxSeconds: 90 },
    message: "Facebook Reels run {minSeconds}–{maxSeconds} seconds. This would publish as a regular video post instead: still visible, less Reels reach.",
    sourceUrl: FB_REELS,
    sourceQuote: "",
  },
  {
    id: "FB-T9",
    platform: "facebook",
    kind: "technical",
    level: "fail",
    title: "Minimum width",
    params: { minWidth: 540 },
    message: "Narrower than 540 px: under Facebook's Reels minimum.",
    sourceUrl: FB_REELS,
    sourceQuote: "",
  },
  account(
    "facebook",
    "A4",
    "Facebook Content Monetization is invite-based; Reels plays count once the Page is invited. Apply from the Professional dashboard.",
    FB_MONETIZATION,
  ),
];

export const DEFAULT_RULE_BY_ID: ReadonlyMap<string, RuleDefault> = new Map(DEFAULT_RULES.map((r) => [r.id, r]));

/** A rule looked up by id, as the gate runs it. */
export type RuleBook = (id: string) => EffectiveRule;

/**
 * The rules the gate runs: each code rule, overridden by its active row in the table. A rule whose
 * rows are all retired (or rejected/proposed only, after a retired one) is off. A rule with no row
 * keeps its code default. Params merge over the defaults, so a number missing from a row falls back.
 */
export function ruleBook(rows: RuleSetting[] = []): RuleBook {
  const active = new Map<string, RuleSetting>();
  const retired = new Set<string>();
  for (const r of rows) {
    if (r.status === "active") active.set(r.id, r);
    else if (r.status === "retired") retired.add(r.id);
  }
  const cache = new Map<string, EffectiveRule>();
  return (id) => {
    const hit = cache.get(id);
    if (hit) return hit;
    const d = DEFAULT_RULE_BY_ID.get(id);
    const row = active.get(id);
    let out: EffectiveRule;
    if (row)
      out = {
        id,
        on: true,
        level: row.level,
        params: { ...(d?.params ?? {}), ...row.params },
        message: row.message || d?.message || "",
        sourceUrl: row.sourceUrl,
      };
    else if (d) out = { id, on: !retired.has(id), level: d.level, params: { ...d.params }, message: d.message, sourceUrl: d.sourceUrl };
    else out = { id, on: false, level: "info", params: {}, message: "", sourceUrl: "" };
    cache.set(id, out);
    return out;
  };
}

/** Replaces `{name}` with the value of that name; unknown names stay as written. */
export function fillMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, name: string) => (name in values ? String(values[name]) : all));
}

/**
 * Checks that a row's params are what the code reads: only names the rule's default has, each a
 * finite number. Answers the first problem, or null. A rule unknown to the code takes any numbers.
 */
export function paramsProblem(id: string, params: unknown): string | null {
  if (!params || typeof params !== "object" || Array.isArray(params)) return 'params must be an object of numbers, e.g. {"maxSeconds": 90}.';
  const d = DEFAULT_RULE_BY_ID.get(id);
  for (const [k, v] of Object.entries(params)) {
    if (typeof v !== "number" || !Number.isFinite(v)) return `params.${k} must be a number.`;
    if (d && !(k in d.params)) return `${id} has no param "${k}". It reads: ${Object.keys(d.params).join(", ") || "none"}.`;
  }
  return null;
}
