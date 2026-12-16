// Where each video is published, per platform (shared/domain/publishing.ts), and the rule that keeps
// a video's status in step with it: a video is "published" when it is live on at least one
// platform, by the factory's publisher or by hand.
import type { PublicationStatus } from "../../../../shared/contracts/publishing";
import { PLATFORMS, type Platform } from "../../../../shared/domain/platforms";
import { platformState, type ChannelPost, type PlatformPublish, type PostState } from "../../../../shared/domain/publishing";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { logActivity } from "../activity";
import { type VideoRow, getVideoRow, setVideoPublished, setVideoUnpublished } from "../media";
import { type PublicationRow, publicationsByVideo } from "./publications.service";
import { countLivePosts, deleteManualPostRow, findManualPost, insertManualPost, listManualPostsOfVideos, type ManualPostRow } from "./publish-state.repo";
import { listPostableAccounts, type AccountBriefRow } from "./social.repo";

/** Where a video is posted: per platform, and its publications (newest first). */
export interface PublishState {
  platforms: PlatformPublish[];
  publications: PublicationRow[];
}

/** A video with where it is posted. */
export interface VideoWithState {
  row: VideoRow;
  state: PublishState;
}

const STATE_OF: Record<PublicationStatus, PostState> = { posted: "posted", posting: "posting", queued: "scheduled", failed: "failed", skipped: "none" };

async function manualPostsByVideo(env: Env, videoIds: string[]): Promise<Map<string, ManualPostRow[]>> {
  const map = new Map<string, ManualPostRow[]>();
  for (const r of await listManualPostsOfVideos(env.DB, videoIds)) map.set(r.video_id, [...(map.get(r.video_id) ?? []), r]);
  return map;
}

// One channel of one platform: its latest publication, if any.
function channelPost(accountId: string, p: PublicationRow | undefined, accounts: AccountBriefRow[]): ChannelPost {
  const acc = accounts.find((a) => a.id === accountId);
  return {
    accountId,
    accountName: p?.account_name || acc?.display_name || "Channel",
    state: p ? STATE_OF[p.status] : "none",
    publicationId: p?.id ?? null,
    manualId: null,
    url: p?.platform_url ?? null,
    at: p ? (p.status === "posted" ? p.posted_at : p.status === "queued" ? p.scheduled_for : p.status === "posting" ? p.started_at : p.updated_at) : null,
    error: p?.status === "failed" ? p.error : "",
    views: p?.views ?? null,
    privacy: p?.privacy ?? null,
    retryCount: p?.retry_count ?? 0,
  };
}

const manualChannelPost = (m: ManualPostRow): ChannelPost => ({
  accountId: null,
  accountName: "Posted by hand",
  state: "posted",
  publicationId: null,
  manualId: m.id,
  url: m.url || null,
  at: m.created_at,
  error: "",
  views: null,
  privacy: null,
  retryCount: 0,
});

/** Per platform, for many videos at once. Channels counted: every channel the video's project
 *  can post to (connected, or connected with a token problem), plus any channel the video was
 *  sent to, plus posts recorded by hand. */
export async function publishStates(env: Env, videos: { id: string; projectId: string }[]): Promise<Map<string, PublishState>> {
  const ids = videos.map((v) => v.id);
  const [pubs, manual, accounts] = await Promise.all([publicationsByVideo(env, ids), manualPostsByVideo(env, ids), listPostableAccounts(env.DB)]);
  const out = new Map<string, PublishState>();
  for (const v of videos) {
    const list = pubs.get(v.id) ?? [];
    const platforms = PLATFORMS.map((platform): PlatformPublish => {
      // The latest attempt per channel (list is newest first).
      const latest = new Map<string, PublicationRow>();
      for (const p of list) if (p.platform === platform && !latest.has(p.account_id)) latest.set(p.account_id, p);
      const channelIds = new Set([...accounts.filter((a) => a.project_id === v.projectId && a.platform === platform).map((a) => a.id), ...latest.keys()]);
      const channels = [...channelIds].map((accountId) => channelPost(accountId, latest.get(accountId), accounts));
      for (const m of manual.get(v.id) ?? []) if (m.platform === platform) channels.push(manualChannelPost(m));
      return { platform, state: platformState(channels), channels };
    });
    out.set(v.id, { platforms, publications: list });
  }
  return out;
}

async function publishStateOf(env: Env, video: { id: string; projectId: string }): Promise<PublishState> {
  return (await publishStates(env, [video])).get(video.id) ?? { platforms: [], publications: [] };
}

/** A video with where it is published. */
export async function videoWithState(env: Env, row: VideoRow): Promise<VideoWithState> {
  return { row, state: await publishStateOf(env, { id: row.id, projectId: row.project_id }) };
}

/** How many posts of the video are live: posted by the publisher, or recorded by hand. */
export const countLivePostsOf = (env: Env, videoId: string): Promise<number> => countLivePosts(env.DB, videoId);

async function isLive(env: Env, videoId: string): Promise<boolean> {
  return (await countLivePostsOf(env, videoId)) > 0;
}

/** Keep the status honest after a post is made or removed. Live somewhere: published.
 *  Live nowhere and marked published: back to the status it had before it was published (a
 *  draft stays a draft, so nobody's approval is invented), or approved when that is unknown.
 *  A video marked published by hand before posts were recorded is only moved back when a
 *  recorded post is removed. */
async function syncPublishedStatus(env: Env, videoId: string, removed = false): Promise<void> {
  if (await isLive(env, videoId)) await setVideoPublished(env, videoId);
  else if (removed) await setVideoUnpublished(env, videoId);
}

/** A status a person sets by hand. Published follows the platforms, so it cannot be picked,
 *  and a video that is live somewhere stays published. */
export async function checkManualStatus(env: Env, videoId: string, next: unknown, current: string): Promise<void> {
  if (next === undefined || next === current) return;
  if (next === "published")
    throw fail(400, "Published follows the platforms: a video is published once it is posted. Post it from Publishing, or record where it was posted by hand.");
  if (current === "published" && (await isLive(env, videoId)))
    throw fail(409, "This video is live on a platform, so it stays published. Remove the recorded post first if it was never posted.");
}

const PLATFORM_URL: Record<Platform, RegExp> = {
  youtube: /(^|\.)(youtube\.com|youtu\.be)$/i,
  tiktok: /(^|\.)tiktok\.com$/i,
  instagram: /(^|\.)instagram\.com$/i,
  facebook: /(^|\.)(facebook\.com|fb\.watch|fb\.com)$/i,
};

/** The link of a post recorded by hand: empty, or a web address on that platform. */
export function manualPostLink(platform: Platform, url: unknown): string {
  const link = typeof url === "string" ? url.trim().slice(0, 500) : "";
  if (!link) return link;
  let host = "";
  try {
    const u = new URL(link);
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error();
    host = u.hostname;
  } catch {
    throw fail(400, "The link must be a full web address, starting with https://.");
  }
  if (!PLATFORM_URL[platform].test(host)) throw fail(400, `That link is not on ${platform}. Paste the post's link from the platform.`);
  return link;
}

async function addManualPost(env: Env, videoId: string, platform: unknown, url: unknown, by: string): Promise<string> {
  if (!(PLATFORMS as unknown[]).includes(platform)) throw fail(400, `Platform must be one of: ${PLATFORMS.join(", ")}.`);
  const p = platform as Platform;
  const link = manualPostLink(p, url);
  const id = newId("mpost");
  await insertManualPost(env.DB, { id, video_id: videoId, platform: p, url: link, created_by: by, created_at: now() });
  await syncPublishedStatus(env, videoId);
  return id;
}

/** The video a post is recorded for (404 when unknown). */
export const videoForManualPost = (env: Env, videoId: string): Promise<VideoRow> => getVideoRow(env, videoId);

/** POST /api/videos/:id/manual-posts: the video is on that platform, and so published. Logged. */
export async function recordManualPost(env: Env, post: { video: VideoRow; platform: unknown; url: unknown }, actor: Actor): Promise<VideoWithState> {
  const { video: row, platform, url } = post;
  await addManualPost(env, row.id, platform, url, actor.name);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "video",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Recorded that ${row.title} was posted by hand on ${String(platform)}`,
  });
  return videoWithState(env, await getVideoRow(env, row.id));
}

async function removeManualPost(env: Env, id: string): Promise<{ videoId: string; platform: Platform }> {
  const row = await findManualPost(env.DB, id);
  if (!row) throw fail(404, `No recorded post with the id "${id}".`);
  await deleteManualPostRow(env.DB, id);
  await syncPublishedStatus(env, row.video_id, true);
  return { videoId: row.video_id, platform: row.platform };
}

/** DELETE /api/manual-posts/:id: the recorded post is removed (a hard delete), logged. */
export async function deleteManualPost(env: Env, id: string, actor: Actor): Promise<VideoWithState> {
  const { videoId, platform } = await removeManualPost(env, id);
  const row = await getVideoRow(env, videoId);
  await logActivity(env, actor, {
    action: "removed",
    entityType: "video",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the hand-recorded ${platform} post of ${row.title}`,
  });
  return videoWithState(env, row);
}
