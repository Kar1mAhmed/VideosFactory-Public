// YouTube: posting a Short (Data API v3 resumable upload) and reading how posted videos do
// (Data API statistics, Analytics API reports). Plain functions: an access token and the data
// in, the result out; YouTube's error text is kept in the thrown message.
// Docs: docs/platforms/youtube.md (upload: section 3, stats: section 8).
import type { FileSource } from "../platform/storage";

const timeout = (ms = 30_000) => AbortSignal.timeout(ms);

const UPLOAD_URL = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";

interface YouTubeShort {
  title: string;
  description: string;
  tags: string[];
  categoryId: string;
  /** The language of the title, description and audio (for search and auto-captions). */
  language: string;
  privacy: "unlisted" | "public" | "private";
  /** Realistic synthetic content or a synthetic voice must be disclosed: the gate decides (needsAiLabel). */
  syntheticMedia: boolean;
}

// YouTube's error as a message: the status and the start of its body, plus its reasons
// (quotaExceeded, uploadLimitExceeded, authError...) when the cut dropped them, because the
// publisher tells a channel that needs reconnecting from a limit by them (publications.rules.ts).
async function youtubeError(what: string, res: Response): Promise<Error> {
  const body = await res.text();
  const shown = body.slice(0, 300);
  let reasons: string[] = [];
  try {
    const data = JSON.parse(body) as { error?: { errors?: { reason?: unknown }[] } };
    reasons = (data.error?.errors ?? []).map((e) => e.reason).filter((r): r is string => typeof r === "string" && !shown.includes(`"${r}"`));
  } catch {
    // Not JSON: the text is all there is.
  }
  return new Error(`YouTube ${what} failed (${res.status}): ${shown}${reasons.length ? ` [reason: ${reasons.join(", ")}]` : ""}`);
}

// Scope needed: youtube.upload. A vertical video of 3 minutes or less is a Short.
export async function uploadYouTubeShort(accessToken: string, short: YouTubeShort, file: FileSource): Promise<{ postId: string; url: string }> {
  // 1. Initiate resumable upload session.
  const initRes = await fetch(UPLOAD_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Upload-Content-Type": "video/mp4",
    },
    body: JSON.stringify({
      snippet: {
        title: short.title,
        description: short.description,
        tags: short.tags,
        categoryId: short.categoryId,
        defaultLanguage: short.language,
        defaultAudioLanguage: short.language,
      },
      status: {
        privacyStatus: short.privacy,
        selfDeclaredMadeForKids: false,
        containsSyntheticMedia: short.syntheticMedia,
      },
    }),
    signal: timeout(),
  });
  if (!initRes.ok) throw await youtubeError("init", initRes);
  const uploadUrl = initRes.headers.get("Location");
  if (!uploadUrl) throw new Error("YouTube did not return an upload URL.");

  // 2. Send the file in pieces. One long request fails as a whole when the connection
  //    drops ("Network connection lost"), and longer videos stay on it longer. Each
  //    piece is its own short request read straight from storage; after a drop, YouTube
  //    is asked how much it has and the upload continues from there.
  const postId = await resumableUpload(uploadUrl, file);
  return { postId, url: `https://www.youtube.com/shorts/${postId}` };
}

// Piece size for YouTube uploads: a multiple of 256 KiB, as the resumable protocol requires.
const CHUNK = 8 * 1024 * 1024;
const MAX_RESUMES = 5;

// How many bytes YouTube has, from a 308 answer's Range header ("bytes=0-1234").
const received = (res: Response) => {
  const range = res.headers.get("Range");
  const end = range ? Number(range.split("-")[1]) : -1;
  return Number.isFinite(end) ? end + 1 : 0;
};

const uploadedId = async (res: Response) => {
  const data = (await res.json().catch(() => ({}))) as { id?: string };
  if (!data.id) throw new Error("YouTube did not return a video id.");
  return data.id;
};

// Upload a file to a YouTube resumable session, in pieces, resuming after dropped
// connections. Returns the new video id.
// Protocol: PUT a piece with "Content-Range: bytes a-b/total" -> 308 (more wanted, the
// Range header says what arrived) or 200/201 (done, the video resource). Status check:
// PUT with no body and "Content-Range: bytes */total".
async function resumableUpload(uploadUrl: string, file: FileSource): Promise<string> {
  const total = await file.size();
  let offset = 0;
  let resumes = 0;
  while (true) {
    const length = Math.min(CHUNK, total - offset);
    let res: Response | null = null;
    let dropped = "";
    try {
      const body = await file.slice(offset, length);
      res = await fetch(uploadUrl, {
        method: "PUT",
        headers: { "Content-Length": String(length), "Content-Range": `bytes ${offset}-${offset + length - 1}/${total}` },
        body,
        signal: timeout(180_000),
      });
    } catch (err) {
      dropped = err instanceof Error ? err.message : String(err);
    }

    if (res && (res.status === 200 || res.status === 201)) return uploadedId(res);
    if (res && res.status === 308) {
      offset = received(res);
      continue;
    }
    // 4xx other than 408/429 will not get better by retrying (e.g. the session expired).
    if (res && res.status < 500 && res.status !== 408 && res.status !== 429) {
      throw await youtubeError("upload", res);
    }
    if (++resumes > MAX_RESUMES) {
      throw new Error(
        `YouTube upload kept failing after ${MAX_RESUMES} resumes at ${Math.round((offset / total) * 100)}%: ${dropped || `HTTP ${res?.status}`}`,
      );
    }
    // Dropped or a server error: wait, then ask YouTube what it has.
    await new Promise((r) => setTimeout(r, 2000 * resumes));
    const status = await fetch(uploadUrl, {
      method: "PUT",
      headers: { "Content-Length": "0", "Content-Range": `bytes */${total}` },
      signal: timeout(),
    }).catch(() => null);
    if (status && (status.status === 200 || status.status === 201)) return uploadedId(status);
    if (status && status.status === 308) offset = received(status);
    else if (status && status.status === 404) throw new Error("The YouTube upload session expired. Retry to start a new one.");
    // No answer: keep the same offset and try the piece again.
  }
}

// ---- stats ----

const chunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
const num = (v: unknown) => (v == null || v === "" ? null : Number(v));
const today = () => new Date().toISOString().slice(0, 10);

interface YouTubeLiveStats {
  views: number | null;
  likes: number | null;
  comments: number | null;
}

export interface YouTubeAnalyticsStats {
  shares: number | null;
  minutesWatched: number | null;
  avgViewDuration: number | null;
  avgViewPercentage: number | null;
  subscribersGained: number | null;
}

// Data API videos.list (part=statistics): views, likes, comments. Live, 1 quota unit per
// 50 videos. Uses the channel's own token (works for unlisted videos too).
export async function youtubeVideoStats(accessToken: string, ids: string[]): Promise<Map<string, YouTubeLiveStats>> {
  const out = new Map<string, YouTubeLiveStats>();
  for (const batch of chunks(ids, 50)) {
    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${batch.join(",")}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) throw new Error(`YouTube Data API ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const data = (await res.json()) as { items?: { id: string; statistics?: Record<string, string> }[] };
    for (const item of data.items ?? []) {
      const s = item.statistics ?? {};
      out.set(item.id, { views: num(s.viewCount), likes: num(s.likeCount), comments: num(s.commentCount) });
    }
  }
  return out;
}

const ANALYTICS_METRICS = ["shares", "estimatedMinutesWatched", "averageViewDuration", "averageViewPercentage", "subscribersGained"];

// Analytics API reports from startDate to today: shares, watch time, average view duration
// and %, subscribers gained. Lags 2-3 days. Needs the yt-analytics.readonly scope (asked at
// connect) and the "YouTube Analytics API" enabled in Google Cloud.
export async function youtubeAnalyticsStats(accessToken: string, ids: string[], startDate: string): Promise<Map<string, YouTubeAnalyticsStats>> {
  const out = new Map<string, YouTubeAnalyticsStats>();
  for (const batch of chunks(ids, 50)) {
    const params = new URLSearchParams({
      ids: "channel==MINE",
      startDate,
      endDate: today(),
      metrics: ANALYTICS_METRICS.join(","),
      dimensions: "video",
      filters: `video==${batch.join(",")}`,
      sort: "-estimatedMinutesWatched",
      maxResults: String(batch.length),
    });
    const res = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${params}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const body = await res.text();
      const hint = /has not been used|is disabled|SERVICE_DISABLED|accessNotConfigured/i.test(body)
        ? ' Enable "YouTube Analytics API" in Google Cloud (APIs & Services → Library).'
        : res.status === 403
          ? " The channel may need reconnecting so it grants the analytics permission."
          : "";
      throw new Error(`YouTube Analytics API ${res.status}.${hint} ${body.slice(0, 160)}`);
    }
    const data = (await res.json()) as { columnHeaders?: { name: string }[]; rows?: (string | number)[][] };
    const cols = (data.columnHeaders ?? []).map((c) => c.name);
    for (const row of data.rows ?? []) {
      const get = (name: string) => num(row[cols.indexOf(name)]);
      out.set(String(row[cols.indexOf("video")]), {
        shares: get("shares"),
        minutesWatched: get("estimatedMinutesWatched"),
        avgViewDuration: get("averageViewDuration"),
        avgViewPercentage: get("averageViewPercentage"),
        subscribersGained: get("subscribersGained"),
      });
    }
  }
  return out;
}
