// Stage 4: read one connected account's figures from its platform and store them, so Claude's
// analytics tools never call a platform. Run per account by syncStats (analytics.service.ts),
// from the 6-hour stats cron and the Analytics page's refresh.
//
// YouTube: Data API counts (views, likes, comments; live) and Analytics API figures (shares,
// watch time, % watched, subscribers; lag 2-3 days); the channel's own figures; a retention
// curve per video about once a week; the newest comments of videos whose count changed.
// Instagram and Facebook: each Reel's counts or insights, as far as the connection's
// permissions allow, and the account's followers. Reads are capped per run (READ_CAPS).
// What each platform gives and why: docs/platforms/analytics-data.md.
import { facebookPageStats, facebookReelStats, instagramAccountStats, instagramMediaStats } from "../../integrations/meta-stats";
import { youtubeAnalyticsStats, youtubeVideoStats, type YouTubeAnalyticsStats } from "../../integrations/youtube";
import { YouTubeScopeError, youtubeChannelStats, youtubeComments, youtubeRetention } from "../../integrations/youtube-stats";
import type { Env } from "../../platform/env";
import { now } from "../../platform/time";
import { type SocialAccountRow, freshAccessToken, listPostedPublications, setPublicationsMissing } from "../publishing";
import { upsertDailyStats, type DailyStats } from "./analytics.repo";
import { READ_CAPS, commentsDue, oldestReadFirst, retentionDue, retentionPoints } from "./video-stats.rules";
import {
  listCommentReadRows,
  listLastFetchedRows,
  listRetentionDayRows,
  upsertChannelStatsRow,
  upsertCommentReadRow,
  upsertCommentRows,
} from "./video-stats.repo";

/** What one account's read stored, and why part of it failed ("" when all worked). */
export interface AccountRead {
  videos: number;
  error: string;
}

type Posted = { id: string; platform_post_id: string; posted_at: string | null };

const today = () => new Date().toISOString().slice(0, 10);
const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

const emptyReading = (publicationId: string, day: string, fetchedAt: string): DailyStats => ({
  publicationId,
  day,
  views: null,
  likes: null,
  comments: null,
  shares: null,
  minutesWatched: null,
  avgViewDuration: null,
  avgViewPercentage: null,
  subscribersGained: null,
  saves: null,
  reach: null,
  retention: null,
  fetchedAt,
});

/** Reads one account; dispatches on its platform. Throws only when nothing could be read. */
export async function readAccount(env: Env, row: SocialAccountRow): Promise<AccountRead> {
  if (row.platform === "youtube") return readYouTube(env, row);
  if (row.platform === "instagram" || row.platform === "facebook") return readMetaAccount(env, row);
  return { videos: 0, error: "" };
}

async function readYouTube(env: Env, row: SocialAccountRow): Promise<AccountRead> {
  const posted = await listPostedPublications(env, row.id);
  const ts = now();
  const day = today();
  const account = await freshAccessToken(env, row);
  const token = account.access_token_enc ?? "";
  const errors: string[] = [];
  // The channel's own figures, read last so the video figures come first in the quota.
  const readChannel = async () => {
    try {
      const c = await youtubeChannelStats(token);
      if (c) await upsertChannelStatsRow(env.DB, { accountId: row.id, day, followers: c.subscribers, views: c.views, videos: c.videos, fetchedAt: ts });
    } catch (err) {
      errors.push(messageOf(err));
    }
  };
  if (!posted.length) {
    await readChannel();
    return { videos: 0, error: errors.join(" · ") };
  }

  const ids = posted.map((p) => p.platform_post_id);
  const live = await youtubeVideoStats(token, ids);

  // Analytics is optional: keep the live numbers even when it fails.
  let deep = new Map<string, YouTubeAnalyticsStats>();
  let analyticsWorks = true;
  try {
    const first = posted.map((p) => (p.posted_at ?? ts).slice(0, 10)).sort()[0];
    deep = await youtubeAnalyticsStats(token, ids, first);
  } catch (err) {
    analyticsWorks = false;
    errors.push(messageOf(err));
  }

  const readings: DailyStats[] = posted
    .filter((p) => live.has(p.platform_post_id) || deep.has(p.platform_post_id))
    .map((p) => {
      const l = live.get(p.platform_post_id);
      const d = deep.get(p.platform_post_id);
      return {
        ...emptyReading(p.id, day, ts),
        views: l?.views ?? null,
        likes: l?.likes ?? null,
        comments: l?.comments ?? null,
        shares: d?.shares ?? null,
        minutesWatched: d?.minutesWatched ?? null,
        avgViewDuration: d?.avgViewDuration ?? null,
        avgViewPercentage: d?.avgViewPercentage ?? null,
        subscribersGained: d?.subscribersGained ?? null,
      };
    });
  const byPublication = new Map(readings.map((r) => [r.publicationId, r]));

  if (analyticsWorks) {
    const error = await readYouTubeRetention(env, token, posted, byPublication);
    if (error) errors.push(error);
  }
  await readYouTubeComments(env, token, posted, byPublication);
  await readChannel();

  // Videos YouTube no longer returns were deleted or made private by the channel. That is the
  // channel's choice, not a problem with the read, so it is kept on the publication (the
  // Analytics page tags the video) rather than reported as the channel's error on every read.
  await setPublicationsMissing(
    env,
    posted.filter((p) => byPublication.has(p.id)).map((p) => p.id),
    posted.filter((p) => !byPublication.has(p.id)).map((p) => p.id),
    ts,
  );
  await upsertDailyStats(env.DB, readings);
  return { videos: readings.length, error: errors.join(" · ") };
}

// The retention curve of the videos that are due (old enough, not read this week), a few per run.
async function readYouTubeRetention(env: Env, token: string, posted: Posted[], readings: Map<string, DailyStats>): Promise<string> {
  const lastDay = new Map(
    (
      await listRetentionDayRows(
        env.DB,
        posted.map((p) => p.id),
      )
    ).map((r) => [r.publication_id, r.day]),
  );
  const due = posted.filter((p) => readings.has(p.id) && retentionDue(p.posted_at, lastDay.get(p.id) ?? null, Date.now()));
  for (const p of oldestReadFirst(due, lastDay, READ_CAPS.retentionVideos)) {
    try {
      const points = retentionPoints(await youtubeRetention(token, p.platform_post_id, (p.posted_at ?? now()).slice(0, 10)));
      const reading = readings.get(p.id);
      if (points && reading) reading.retention = JSON.stringify(points);
    } catch (err) {
      return messageOf(err); // the same failure would repeat for the others
    }
  }
  return "";
}

// The newest comments of videos whose comment count changed since the last read. A refusal for
// the token's permissions is stored on the publication (get_video_comments says so), counted as
// read at that count so it is not retried every run, and stops the account's comment reads.
async function readYouTubeComments(env: Env, token: string, posted: Posted[], readings: Map<string, DailyStats>): Promise<void> {
  const last = new Map(
    (
      await listCommentReadRows(
        env.DB,
        posted.map((p) => p.id),
      )
    ).map((r) => [r.publication_id, r]),
  );
  const due = posted
    .filter((p) => commentsDue(readings.get(p.id)?.comments ?? null, last.get(p.id)?.comment_count))
    .sort((a, b) => (b.posted_at ?? "").localeCompare(a.posted_at ?? ""))
    .slice(0, READ_CAPS.commentVideos);
  for (const p of due) {
    const count = readings.get(p.id)?.comments ?? null;
    const at = now();
    try {
      const comments = await youtubeComments(token, p.platform_post_id, READ_CAPS.commentsPerVideo);
      await upsertCommentRows(
        env.DB,
        comments.map((c) => ({
          publicationId: p.id,
          commentId: c.id,
          author: c.author.slice(0, 200),
          body: c.text.slice(0, 5000),
          likes: c.likes,
          replies: c.replies,
          publishedAt: c.publishedAt,
          updatedAt: c.updatedAt,
          fetchedAt: at,
        })),
      );
      await upsertCommentReadRow(env.DB, { publicationId: p.id, count, at, error: "" });
    } catch (err) {
      await upsertCommentReadRow(env.DB, { publicationId: p.id, count, at, error: messageOf(err).slice(0, 500) });
      if (err instanceof YouTubeScopeError) return;
    }
  }
}

// Instagram and Facebook: the Reels read least recently first, up to the cap, and the account's
// followers. Each Reel is its own call, so one failing Reel does not stop the others.
async function readMetaAccount(env: Env, row: SocialAccountRow): Promise<AccountRead> {
  const posted = await listPostedPublications(env, row.id);
  const ts = now();
  const day = today();
  const account = await freshAccessToken(env, row);
  const token = account.access_token_enc ?? "";
  const viaFacebook = Boolean(account.scope?.includes("via_facebook"));
  const insights = /instagram_(business_)?manage_insights/.test(account.scope ?? "");
  const errors: string[] = [];

  try {
    const a =
      row.platform === "instagram"
        ? await instagramAccountStats(token, account.platform_account_id, viaFacebook)
        : await facebookPageStats(token, account.platform_account_id);
    await upsertChannelStatsRow(env.DB, { accountId: row.id, day, followers: a.followers, views: null, videos: a.videos, fetchedAt: ts });
  } catch (err) {
    errors.push(messageOf(err));
  }

  const lastRead = new Map(
    (
      await listLastFetchedRows(
        env.DB,
        posted.map((p) => p.id),
      )
    ).map((r) => [r.publication_id, r.fetched_at]),
  );
  const readings: DailyStats[] = [];
  let videoError = "";
  for (const p of oldestReadFirst(posted, lastRead, READ_CAPS.metaVideos)) {
    try {
      if (row.platform === "instagram") {
        const s = await instagramMediaStats(token, p.platform_post_id, { viaFacebook, insights });
        readings.push({
          ...emptyReading(p.id, day, ts),
          views: s.views,
          likes: s.likes,
          comments: s.comments,
          shares: s.shares,
          saves: s.saves,
          reach: s.reach,
          avgViewDuration: s.avgViewDuration,
          minutesWatched: s.minutesWatched,
        });
      } else {
        const s = await facebookReelStats(token, p.platform_post_id);
        const points = retentionPoints(s.retention);
        readings.push({
          ...emptyReading(p.id, day, ts),
          views: s.views,
          reach: s.reach,
          likes: s.likes,
          comments: s.comments,
          shares: s.shares,
          avgViewDuration: s.avgViewDuration,
          minutesWatched: s.minutesWatched,
          retention: points ? JSON.stringify(points) : null,
        });
      }
    } catch (err) {
      videoError ||= messageOf(err); // the first is enough: the others usually say the same
    }
  }
  if (videoError) errors.push(videoError);
  await setPublicationsMissing(
    env,
    readings.map((r) => r.publicationId),
    [],
    ts,
  );
  await upsertDailyStats(env.DB, readings);
  return { videos: readings.length, error: errors.join(" · ") };
}
