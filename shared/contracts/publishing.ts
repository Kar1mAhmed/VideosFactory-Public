// What the publishing API sends and receives: publications (one post of a video to one
// channel), social accounts, connect links and the platform checks. Pure types and constants,
// used by the Worker's views and the dashboard's calls.
import type { HealthStatus, IncidentKind, MonetizationState, PayoutMode } from "../domain/channel-health";
import type { RuleKind, RuleLevel, RuleParams, RulePlatform, RuleStatus } from "../domain/platform-rules";
import type { Finding, Platform, Verdict } from "../domain/platforms";
import type { PlatformPublish } from "../domain/publishing";
import type { TikTokCreator, TikTokPostOptions } from "../domain/tiktok-post";

/** A publication's life: queued (waiting or scheduled), posting, then posted or failed. */
export const PUBLICATION_STATUSES = ["queued", "posting", "posted", "failed", "skipped"] as const;
export type PublicationStatus = (typeof PUBLICATION_STATUSES)[number];

/** New posts are public, except a TikTok post the person sent to Friends or Followers ("unlisted")
 *  or Only me ("private"). Older posts may be any of the three. */
export const PUBLICATION_PRIVACIES = ["public", "unlisted", "private"] as const;
export type PublicationPrivacy = (typeof PUBLICATION_PRIVACIES)[number];

export const SOCIAL_ACCOUNT_STATUSES = ["pending", "connected", "error", "revoked"] as const;
export type SocialAccountStatus = (typeof SOCIAL_ACCOUNT_STATUSES)[number];

/** The platforms that connect with their own sign-in (YouTube connects through Google). */
export const OAUTH_PROVIDERS = ["facebook", "instagram", "tiktok"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export interface PublicationView {
  id: string;
  videoId: string;
  accountId: string;
  /** The channel's name, e.g. the YouTube channel title. */
  accountName: string;
  /** Latest view count, once the stats job has read it. */
  views: number | null;
  platform: Platform;
  status: PublicationStatus;
  privacy: PublicationPrivacy;
  platformPostId: string | null;
  platformUrl: string | null;
  scheduledFor: string | null;
  startedAt: string | null;
  postedAt: string | null;
  error: string;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SocialAccountView {
  id: string;
  projectId: string;
  projectName: string;
  platform: Platform;
  displayName: string;
  platformAccountId: string;
  scope: string;
  status: SocialAccountStatus;
  errorMessage: string;
  connectedAt: string | null;
  connectedBy: string;
  /** True when the account renews its own access token. */
  canRefresh: boolean;
  tokenExpiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /api/social-accounts */
export interface SocialAccountsResponse {
  accounts: SocialAccountView[];
  googleReady: boolean;
  /** Which "Connect with ..." buttons can work (their secrets are set). */
  oauthReady: Record<OAuthProvider, boolean>;
}

export interface ConnectLinkView {
  id: string;
  projectId: string;
  projectName: string;
  platform: Platform;
  label: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  useCount: number;
  lastUsedAt: string | null;
  active: boolean;
}

export interface CheckView {
  platform: Platform;
  /** A stored check is pass, warn or fail; "info" exists only on findings. */
  verdict: Exclude<Verdict, "info">;
  findings: Finding[];
  acknowledgedBy: string | null;
  acknowledgedAt: string | null;
  checkedAt: string;
}

/** Where a video is, per platform, and every publication of it (newest first). */
export interface PublishStateView {
  platforms: PlatformPublish[];
  publications: PublicationView[];
}

// ---- request bodies ----

export interface PublicationTargetInput {
  platform: Platform;
  accountId: string;
  scheduledFor?: string;
  /** TikTok only: what the person chose in the send dialog. Without it (a Claude session's
   *  schedule_video) the post asks for public with comments, Duet and Stitch on. */
  tiktok?: TikTokPostOptions;
}

/** GET /api/social-accounts/:id/tiktok-creator: the TikTok account right before posting. */
export interface TikTokCreatorResponse {
  creator: TikTokCreator;
}

/** POST /api/publications */
export interface PublicationsInput {
  videoId: string;
  platforms: PublicationTargetInput[];
}

/** POST /api/videos/:id/manual-posts */
export interface ManualPostInput {
  platform: Platform;
  url?: string;
}

/** POST /api/social-accounts */
export interface SocialAccountInput {
  projectId: string;
  platform: Platform;
  displayName?: string;
  platformAccountId?: string;
  scope?: string;
}

/** POST /api/social-accounts/:id/tokens */
export interface SocialTokensInput {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  scope?: string;
  displayName?: string;
  platformAccountId?: string;
}

/** PATCH /api/social-accounts/:id: move the account to another project. */
export interface MoveSocialAccountInput {
  projectId: string;
}

/** POST /api/connect-links */
export interface ConnectLinkInput {
  projectId: string;
  label?: string;
}

/** POST /api/connect-links: the only time the full link is returned. */
export interface ConnectLinkCreated {
  link: ConnectLinkView;
  url: string;
}

// ---- responses ----

/** GET /api/publications?video=<id> and POST /api/publications */
export interface PublicationListResponse {
  publications: PublicationView[];
}

/** GET /api/publications/:id and POST /api/publications/:id/publish */
export interface PublicationResponse {
  publication: PublicationView;
}

/** POST /api/social-accounts, POST /api/social-accounts/:id/tokens and PATCH /api/social-accounts/:id */
export interface SocialAccountResponse {
  account: SocialAccountView;
}

/** GET /api/connect-links */
export interface ConnectLinkListResponse {
  links: ConnectLinkView[];
}

/** GET and POST /api/videos/:id/checks, POST /api/videos/:id/checks/:platform/ack */
export interface CheckListResponse {
  checks: CheckView[];
}

// ---- channel health (docs/platforms/FRAMEWORK.md, part 5) ----

/** A strike or policy warning a person recorded from the platform's notice. */
export interface ChannelIncidentView {
  id: string;
  accountId: string;
  kind: IncidentKind;
  /** YYYY-MM-DD, the date on the platform's notice. */
  happenedOn: string;
  note: string;
  createdBy: string;
  createdAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
  /** Still counts: not resolved and within 90 days of its date. */
  active: boolean;
}

/** One connected channel: what it earns, what could hurt it, and green, amber or red. */
export interface ChannelHealthView {
  accountId: string;
  projectId: string;
  projectName: string;
  platform: Platform;
  displayName: string;
  connection: SocialAccountStatus;
  status: HealthStatus;
  /** Why, worst first. */
  reasons: string[];
  /** When the status last changed, or null before it was first recorded. */
  statusSince: string | null;
  monetization: {
    /** How the platform pays this channel: a programme (YouTube), by invite (Facebook) or not at all (reach only). */
    payout: PayoutMode;
    /** Set by hand; always "unknown" on reach-only platforms. */
    state: MonetizationState;
    note: string;
    setBy: string;
    setAt: string | null;
  };
  pace: {
    uploads24h: number;
    uploads7d: number;
    dailyLimit: number;
    weeklyLimit: number;
    /** True when the channel has its own limit instead of the platform's default. */
    ownLimit: boolean;
  };
  originality: {
    /** Posted videos read (at most 10). */
    videos: number;
    /** 0..1, average of each script's closest match among them; null below two videos. */
    averageOverlap: number | null;
  };
  warnShare: {
    /** Posted videos read (at most 30). */
    published: number;
    /** Of those, how many had a WARN verdict for this platform. */
    warned: number;
  };
  /** Active incidents first, then those resolved or expired in the last 90 days. */
  incidents: ChannelIncidentView[];
}

/** GET /api/channel-health?project= */
export interface ChannelHealthResponse {
  channels: ChannelHealthView[];
}

/** PATCH /api/channel-health/:accountId, POST .../incidents, POST /api/channel-incidents/:id/resolve */
export interface ChannelHealthItemResponse {
  channel: ChannelHealthView;
}

/** PATCH /api/channel-health/:accountId: only what is sent changes. dailyLimit null goes back to the default. */
export interface ChannelHealthInput {
  monetization?: MonetizationState;
  monetizationNote?: string;
  dailyLimit?: number | null;
}

/** POST /api/channel-health/:accountId/incidents */
export interface ChannelIncidentInput {
  kind: IncidentKind;
  happenedOn: string;
  note?: string;
}

// ---- the rules registry (docs/platforms/FRAMEWORK.md, part 1) ----

/** One row of the platform_rules table. `uid` is the row; `id` the rule (YT-M2), shared by its rows. */
export interface PlatformRuleView {
  uid: string;
  id: string;
  platform: RulePlatform;
  kind: RuleKind;
  level: RuleLevel;
  title: string;
  params: RuleParams;
  message: string;
  sourceUrl: string;
  sourceQuote: string;
  /** Why the change was proposed (proposals), empty otherwise. */
  reason: string;
  /** A proposal that asks to switch the rule off. */
  retire: boolean;
  status: RuleStatus;
  verifiedAt: string | null;
  /** verifiedAt is older than 45 days, or missing. */
  stale: boolean;
  /** The gate has a check for this rule id. False for a new rule the watcher proposed: it needs code before it runs. */
  hasCheck: boolean;
  createdBy: string;
  createdAt: string;
  updatedBy: string;
  updatedAt: string;
}

/** GET /api/platform-rules */
export interface PlatformRuleListResponse {
  rules: PlatformRuleView[];
}

/** PATCH /api/platform-rules/:uid (admins). Only the fields sent change. `verified: true` sets verifiedAt to now. */
export interface PlatformRuleEditInput {
  level?: RuleLevel;
  title?: string;
  params?: RuleParams;
  message?: string;
  sourceUrl?: string;
  sourceQuote?: string;
  /** active or retired: switch the rule on or off. Not for proposals (approve or reject them). */
  status?: "active" | "retired";
  verified?: boolean;
}

/** PATCH /api/platform-rules/:uid, POST .../approve and .../reject: the row as it is now. */
export interface PlatformRuleResponse {
  rule: PlatformRuleView;
  /** Videos in review whose checks ran again because the active rules changed. */
  rechecked: number;
}
