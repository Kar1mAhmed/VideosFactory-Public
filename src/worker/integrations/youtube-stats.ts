// YouTube reads beyond the per-video counts (youtube.ts): the channel's own figures, a video's
// audience retention curve and its public comments. Plain functions: an access token in, data
// out. What each needs and costs: docs/platforms/analytics-data.md.

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const today = () => new Date().toISOString().slice(0, 10);

export interface YouTubeChannelStats {
  /** Null when the channel hides its subscriber count. */
  subscribers: number | null;
  views: number | null;
  videos: number | null;
}

// Data API channels.list (part=statistics, mine=true): 1 quota unit. Scope youtube.readonly.
export async function youtubeChannelStats(accessToken: string): Promise<YouTubeChannelStats | null> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=statistics&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`YouTube channel stats ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { items?: { statistics?: Record<string, unknown> }[] };
  const s = data.items?.[0]?.statistics;
  if (!s) return null;
  return { subscribers: s.hiddenSubscriberCount === true ? null : num(s.subscriberCount), views: num(s.viewCount), videos: num(s.videoCount) };
}

// Analytics API: audienceWatchRatio by elapsedVideoTimeRatio (100 points from 0.01 to 1) for one
// video since startDate. Returns [ratio, watch ratio] pairs, empty when YouTube has no curve yet
// (too few views). Scope yt-analytics.readonly.
export async function youtubeRetention(accessToken: string, videoId: string, startDate: string): Promise<[number, number][]> {
  const params = new URLSearchParams({
    ids: "channel==MINE",
    startDate,
    endDate: today(),
    metrics: "audienceWatchRatio",
    dimensions: "elapsedVideoTimeRatio",
    filters: `video==${videoId}`,
  });
  const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`YouTube retention ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { rows?: (string | number)[][] };
  return (data.rows ?? []).map((r) => [Number(r[0]), Number(r[1])] as [number, number]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
}

export interface YouTubeComment {
  id: string;
  author: string;
  text: string;
  likes: number | null;
  replies: number | null;
  publishedAt: string | null;
  updatedAt: string | null;
}

/** Thrown when Google refuses the call for the token's permissions (not a passing failure). */
export class YouTubeScopeError extends Error {}

// Data API commentThreads.list: the newest top-level comments of one video, up to 100 per call,
// 1 quota unit. Google documents the youtube.force-ssl scope for authorized calls; the channel
// tokens hold youtube.readonly, so Google may refuse (403): that is thrown as YouTubeScopeError.
// Comments turned off on the video (403 commentsDisabled) give an empty list.
export async function youtubeComments(accessToken: string, videoId: string, max = 100): Promise<YouTubeComment[]> {
  const params = new URLSearchParams({ part: "snippet", videoId, maxResults: String(Math.min(100, max)), order: "time", textFormat: "plainText" });
  const res = await fetch(`https://www.googleapis.com/youtube/v3/commentThreads?${params}`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 403 && /commentsDisabled/.test(body)) return [];
    if (res.status === 403 && /insufficient/i.test(body)) {
      throw new YouTubeScopeError(`YouTube refused to list comments with this channel's permissions (403). ${body.slice(0, 160)}`);
    }
    throw new Error(`YouTube comments ${res.status}: ${body.slice(0, 200)}`);
  }
  interface Thread {
    id?: string;
    snippet?: {
      totalReplyCount?: number;
      topLevelComment?: { id?: string; snippet?: Record<string, unknown> };
    };
  }
  const data = (await res.json()) as { items?: Thread[] };
  return (data.items ?? []).flatMap((t) => {
    const c = t.snippet?.topLevelComment;
    const s = c?.snippet ?? {};
    const id = c?.id ?? t.id;
    if (!id) return [];
    return [
      {
        id,
        author: typeof s.authorDisplayName === "string" ? s.authorDisplayName : "",
        text: typeof s.textOriginal === "string" ? s.textOriginal : typeof s.textDisplay === "string" ? s.textDisplay : "",
        likes: num(s.likeCount),
        replies: num(t.snippet?.totalReplyCount),
        publishedAt: typeof s.publishedAt === "string" ? s.publishedAt : null,
        updatedAt: typeof s.updatedAt === "string" ? s.updatedAt : null,
      },
    ];
  });
}
