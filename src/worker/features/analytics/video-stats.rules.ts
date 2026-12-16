// Pure rules of the detailed video stats (MCP analytics): which figure each platform gives with
// the permissions the dashboard holds, how much the stats cron reads per run, and the retention
// curve's shape. The same facts, with sources, are in docs/platforms/analytics-data.md.
import type { Platform } from "../../../../shared/domain/platforms";

/** Per-video figures, in the order the tools show them. */
export const VIDEO_METRICS = [
  "views",
  "likes",
  "comments",
  "shares",
  "saves",
  "reach",
  "followers_gained",
  "minutes_watched",
  "avg_view_duration",
  "avg_view_percentage",
  "retention",
] as const;
export type VideoMetric = (typeof VIDEO_METRICS)[number];

export const VIDEO_METRIC_LABELS: Record<VideoMetric, string> = {
  views: "views",
  likes: "likes",
  comments: "comments",
  shares: "shares",
  saves: "saves",
  reach: "reach",
  followers_gained: "followers gained",
  minutes_watched: "minutes watched",
  avg_view_duration: "average view (s)",
  avg_view_percentage: "% watched",
  retention: "retention",
};

export const CHANNEL_METRICS = ["followers", "views", "videos"] as const;
export type ChannelMetric = (typeof CHANNEL_METRICS)[number];

/** Why a figure is null: given (not read yet, or the platform has none yet), not given by the
 *  platform's API at all, given only with a permission the connection does not hold, or given
 *  but not collected by the dashboard. */
export type Availability = { kind: "given" } | { kind: "never"; why: string } | { kind: "permission"; why: string } | { kind: "uncollected"; why: string };

const given: Availability = { kind: "given" };
const never = (why: string): Availability => ({ kind: "never", why });
const permission = (why: string): Availability => ({ kind: "permission", why });
const uncollected = (why: string): Availability => ({ kind: "uncollected", why });

const TIKTOK_VIDEO = permission("TikTok gives video counts only with the video.list scope, which the TikTok connection does not ask for");
const IG_INSIGHTS = permission(
  "Instagram gives it only with the insights permission (instagram_business_manage_insights, Instagram Login); an account connected through a Facebook Page has it only if instagram_manage_insights was granted when it was connected (connect it again)",
);

export const VIDEO_AVAILABILITY: Record<Platform, Record<VideoMetric, Availability>> = {
  youtube: {
    views: given,
    likes: given,
    comments: given,
    shares: given,
    saves: never("YouTube has no saves figure"),
    reach: never("YouTube's API has no reach figure"),
    followers_gained: given,
    minutes_watched: given,
    avg_view_duration: given,
    avg_view_percentage: given,
    retention: given,
  },
  instagram: {
    views: IG_INSIGHTS,
    likes: given,
    comments: given,
    shares: IG_INSIGHTS,
    saves: IG_INSIGHTS,
    reach: IG_INSIGHTS,
    followers_gained: never("Instagram gives follows per post, not per Reel"),
    minutes_watched: IG_INSIGHTS,
    avg_view_duration: IG_INSIGHTS,
    avg_view_percentage: never("Instagram gives no % watched for Reels"),
    retention: never("Instagram's API gives no retention curve"),
  },
  facebook: {
    views: given,
    likes: given,
    comments: given,
    shares: given,
    saves: never("Facebook's video insights have no saves figure"),
    reach: given,
    followers_gained: never("Facebook gives no followers gained per Reel"),
    minutes_watched: given,
    avg_view_duration: given,
    avg_view_percentage: never("Facebook gives no % watched"),
    retention: given,
  },
  tiktok: {
    views: TIKTOK_VIDEO,
    likes: TIKTOK_VIDEO,
    comments: TIKTOK_VIDEO,
    shares: TIKTOK_VIDEO,
    saves: never("TikTok's API has no saves figure"),
    reach: never("TikTok's API has no reach figure"),
    followers_gained: never("TikTok gives no followers gained per video"),
    minutes_watched: never("TikTok's API has no watch time"),
    avg_view_duration: never("TikTok's API has no watch time"),
    avg_view_percentage: never("TikTok's API has no watch time"),
    retention: never("TikTok's API has no retention"),
  },
};

export const CHANNEL_AVAILABILITY: Record<Platform, Record<ChannelMetric, Availability>> = {
  youtube: { followers: given, views: given, videos: given },
  instagram: {
    followers: given,
    views: uncollected("Instagram gives account views only as daily insights (insights permission); not built yet"),
    videos: given,
  },
  facebook: {
    followers: given,
    views: uncollected("Page views come from Page insights, which are not collected yet"),
    videos: never("Facebook gives no video count on the Page"),
  },
  tiktok: {
    followers: permission("TikTok gives followers only with the user.info.stats scope, which the TikTok connection does not ask for"),
    views: never("TikTok gives no channel views"),
    videos: permission("TikTok gives the video count only with the user.info.stats scope"),
  },
};

/** Where comment text comes from, per platform, or why there is none. */
export const COMMENT_AVAILABILITY: Record<Platform, Availability> = {
  youtube: given,
  instagram: permission(
    "Instagram gives comment text only with instagram_business_manage_comments (or instagram_manage_comments), which the connection does not ask for",
  ),
  facebook: permission("Facebook gives comment text on a Page's Reels only with pages_read_user_content, which the connection does not ask for"),
  tiktok: never("TikTok's API gives no comment text to apps like this one"),
};

/** Platforms the stats cron reads. TikTok has nothing to read with the scopes it holds. */
export const COLLECTED_PLATFORMS: Platform[] = ["youtube", "instagram", "facebook"];

/** Per account and per run, to stay inside the platforms' rate limits. */
export const READ_CAPS = {
  /** Instagram and Facebook: one or two calls per Reel. */
  metaVideos: 25,
  /** YouTube retention: one Analytics call per video. */
  retentionVideos: 5,
  /** YouTube comments: one Data API call (1 unit) per video. */
  commentVideos: 10,
  commentsPerVideo: 100,
};

const DAY_MS = 86_400_000;
/** YouTube needs a few days of views before a retention curve; it is then read once a week. */
const RETENTION_MIN_AGE_MS = 3 * DAY_MS;
const RETENTION_EVERY_MS = 7 * DAY_MS;

/** The items read least recently first (never read before all others), at most `cap`. */
export function oldestReadFirst<T extends { id: string }>(items: T[], lastRead: Map<string, string>, cap: number): T[] {
  return [...items].sort((a, b) => (lastRead.get(a.id) ?? "").localeCompare(lastRead.get(b.id) ?? "")).slice(0, cap);
}

/** Whether a video's retention curve should be read now. */
export function retentionDue(postedAt: string | null, lastReadDay: string | null, nowMs: number): boolean {
  if (!postedAt || nowMs - Date.parse(postedAt) < RETENTION_MIN_AGE_MS) return false;
  return !lastReadDay || nowMs - Date.parse(`${lastReadDay}T00:00:00Z`) >= RETENTION_EVERY_MS;
}

/** Whether a video's comments should be read now: it has some and the count changed since the last read. */
export const commentsDue = (count: number | null, lastCount: number | null | undefined): boolean => count != null && count > 0 && count !== lastCount;

/** A retention curve cut to 10 points (10%, 20%... 100% of the video), each the platform's
 *  share of viewers at the nearest point, rounded to 3 places. Null when there is no curve. */
export function retentionPoints(curve: [number, number][]): [number, number][] | null {
  if (!curve.length) return null;
  return Array.from({ length: 10 }, (_, i) => {
    const at = (i + 1) / 10;
    const nearest = curve.reduce((best, p) => (Math.abs(p[0] - at) < Math.abs(best[0] - at) ? p : best));
    return [at, Math.round(nearest[1] * 1000) / 1000] as [number, number];
  });
}
