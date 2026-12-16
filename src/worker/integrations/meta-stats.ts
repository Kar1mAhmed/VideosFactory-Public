// Meta reads for analytics: Instagram media counts and insights, Facebook Reel insights, and the
// account figures (followers). Plain functions: an access token in, data out. Which permission
// each needs: docs/platforms/analytics-data.md. Posting is in meta.ts.

const FACEBOOK_GRAPH = "https://graph.facebook.com/v21.0";
const INSTAGRAM_GRAPH = "https://graph.instagram.com/v21.0";
const host = (viaFacebook: boolean) => (viaFacebook ? FACEBOOK_GRAPH : INSTAGRAM_GRAPH);

const num = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v !== "" && Number.isFinite(Number(v)) ? Number(v) : null;

async function getJson<T>(url: string, accessToken: string, what: string): Promise<T> {
  // The token goes in access_token, as every posting call in meta.ts sends it: graph.instagram.com
  // does not take a Bearer header. Errors carry only Meta's answer, never this address.
  const withToken = `${url}${url.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetch(withToken, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${what} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return (await res.json()) as T;
}

/** Insights answer: each metric's lifetime value, either in values[0].value or total_value.value. */
export interface InsightsAnswer {
  data?: { name?: string; values?: { value?: unknown }[]; total_value?: { value?: unknown } }[];
}

function insightValues(a: InsightsAnswer): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const m of a.data ?? []) if (m.name) out.set(m.name, m.values?.[0]?.value ?? m.total_value?.value);
  return out;
}

export interface InstagramMediaStats {
  views: number | null;
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
  /** Seconds. */
  avgViewDuration: number | null;
  minutesWatched: number | null;
}

const IG_REEL_METRICS = "views,reach,likes,comments,shares,saved,ig_reels_avg_watch_time,ig_reels_video_view_total_time";

// One Reel's figures. Counts (like_count, comments_count) need only the basic permission;
// insights (views, reach, shares, saves, watch time) need instagram_business_manage_insights or
// instagram_manage_insights, so they are read only when `insights` is true.
export async function instagramMediaStats(accessToken: string, mediaId: string, o: { viaFacebook: boolean; insights: boolean }): Promise<InstagramMediaStats> {
  const base = host(o.viaFacebook);
  const fields = await getJson<{ like_count?: unknown; comments_count?: unknown }>(
    `${base}/${mediaId}?fields=like_count,comments_count`,
    accessToken,
    "Instagram media",
  );
  const out: InstagramMediaStats = {
    views: null,
    reach: null,
    likes: num(fields.like_count),
    comments: num(fields.comments_count),
    shares: null,
    saves: null,
    avgViewDuration: null,
    minutesWatched: null,
  };
  if (!o.insights) return out;
  const v = insightValues(await getJson<InsightsAnswer>(`${base}/${mediaId}/insights?metric=${IG_REEL_METRICS}`, accessToken, "Instagram insights"));
  const avgMs = num(v.get("ig_reels_avg_watch_time"));
  const totalMs = num(v.get("ig_reels_video_view_total_time"));
  return {
    views: num(v.get("views")),
    reach: num(v.get("reach")),
    likes: num(v.get("likes")) ?? out.likes,
    comments: num(v.get("comments")) ?? out.comments,
    shares: num(v.get("shares")),
    saves: num(v.get("saved")),
    avgViewDuration: avgMs == null ? null : avgMs / 1000,
    minutesWatched: totalMs == null ? null : totalMs / 60_000,
  };
}

export interface MetaAccountStats {
  followers: number | null;
  videos: number | null;
}

// The Instagram account's followers and media count (basic permission).
export async function instagramAccountStats(accessToken: string, igUserId: string, viaFacebook: boolean): Promise<MetaAccountStats> {
  const a = await getJson<{ followers_count?: unknown; media_count?: unknown }>(
    `${host(viaFacebook)}/${igUserId}?fields=followers_count,media_count`,
    accessToken,
    "Instagram account",
  );
  return { followers: num(a.followers_count), videos: num(a.media_count) };
}

export interface FacebookReelStats {
  views: number | null;
  /** People who saw it (Reels only). */
  reach: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  avgViewDuration: number | null;
  minutesWatched: number | null;
  /** [share of the video 0-1, share of viewers still watching], from the retention graph. */
  retention: [number, number][];
}

const first = (v: Map<string, unknown>, names: string[]) => {
  for (const n of names) {
    const x = num(v.get(n));
    if (x != null) return x;
  }
  return null;
};
const record = (x: unknown): Record<string, unknown> => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {});
const sum = (r: Record<string, unknown>) => {
  const xs = Object.values(r)
    .map(num)
    .filter((x): x is number => x != null);
  return xs.length ? xs.reduce((a, b) => a + b, 0) : null;
};

// A Reel's figures from its video_insights answer. Reels report under their own names
// (fb_reels_total_plays, post_video_*, post_impressions_unique); other videos under total_video_*.
// Both are read, the Reels name first, so a Reel and a plain video both give their numbers.
export function facebookReelFigures(answer: InsightsAnswer): FacebookReelStats {
  const v = insightValues(answer);
  const actions = record(v.get("total_video_stories_by_action_type"));
  const social = record(v.get("post_video_social_actions"));
  const reactions = record(v.get("post_video_likes_by_reaction_type"));
  const graph = record(v.get("post_video_retention_graph") ?? v.get("total_video_retention_graph"));
  const keys = Object.keys(graph)
    .map(Number)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const last = keys.length ? keys[keys.length - 1] : 0;
  const avgMs = first(v, ["post_video_avg_time_watched", "total_video_avg_time_watched"]);
  const totalMs = first(v, ["post_video_view_time", "total_video_view_total_time"]);
  return {
    views: first(v, ["fb_reels_total_plays", "blue_reels_play_count", "total_video_views"]),
    reach: first(v, ["post_impressions_unique"]),
    likes: sum(reactions) ?? num(actions.like),
    comments: num(social.COMMENT ?? social.comment) ?? num(actions.comment),
    shares: num(social.SHARE ?? social.share) ?? num(actions.share),
    avgViewDuration: avgMs == null ? null : avgMs / 1000,
    minutesWatched: totalMs == null ? null : totalMs / 60_000,
    retention: last ? keys.flatMap((k) => (num(graph[String(k)]) == null ? [] : [[k / last, num(graph[String(k)]) ?? 0] as [number, number]])) : [],
  };
}

// One Reel's lifetime video insights (Page token, pages_read_engagement, ANALYZE task on the Page).
// No metric list is sent: Facebook then returns every metric it has for this video, so a name it
// does not know for Reels cannot fail the whole read (it refuses the call when one asked-for
// metric is invalid, and Reels do not report the total_video_* metrics plain videos do).
export async function facebookReelStats(pageToken: string, videoId: string): Promise<FacebookReelStats> {
  return facebookReelFigures(await getJson<InsightsAnswer>(`${FACEBOOK_GRAPH}/${videoId}/video_insights`, pageToken, "Facebook video insights"));
}

// The Page's followers (pages_read_engagement).
export async function facebookPageStats(pageToken: string, pageId: string): Promise<MetaAccountStats> {
  const p = await getJson<{ followers_count?: unknown }>(`${FACEBOOK_GRAPH}/${pageId}?fields=followers_count`, pageToken, "Facebook Page");
  return { followers: num(p.followers_count), videos: null };
}
