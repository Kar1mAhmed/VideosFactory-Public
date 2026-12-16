// Publications: one attempt to post a video to one platform account, and the state machine
// that runs it: queued -> posting -> posted or failed (skipped is set by hand). Posting claims
// the row first so the cron and "Post now" never upload twice, renews the token before (and
// once after a 401), and the cron fails uploads that were cut off so they can be retried.
// The platform calls themselves are in platforms.service.ts and integrations/.
import type { PublicationPrivacy, PublicationStatus } from "../../../../shared/contracts/publishing";
import { parseTikTokPostOptions, tiktokPostProblem, type TikTokPostDraft, type TikTokPostOptions } from "../../../../shared/domain/tiktok-post";
import type { Actor, Env } from "../../platform/env";
import { parseJson } from "../../platform/db";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { logActivity } from "../activity";
import { getVideoRow, setApprovedVideoPublished } from "../media";
import { PLATFORM_ADAPTERS } from "./platforms.service";
import {
  countBusyPublications,
  countPostingPublications,
  claimQueuedPublication,
  deletePublicationRow,
  failStuckPublications,
  findActivePublication,
  findLatestPublicationOptions,
  findPublicationById,
  insertPublication,
  listDuePublicationIds,
  listPostedPublicationRows,
  listPublicationsOfVideos,
  setPublicationsMissingRows,
  listVideoPublications,
  updatePublicationStatusRow,
  type PublicationRow,
} from "./publications.repo";
import { isAccountProblem, tiktokPublicationPrivacy } from "./publications.rules";
import { findSocialAccountBrief } from "./social.repo";
import { freshAccessToken, getSocialAccountRow, markSocialAccountError } from "./social.service";

export type { PublicationRow } from "./publications.repo";

/** GET /api/publications?video=<id> */
export async function listPublicationsOfVideo(env: Env, videoId: string | undefined): Promise<PublicationRow[]> {
  if (!videoId) throw fail(400, "Provide ?video=<id>.");
  return listVideoPublications(env.DB, videoId);
}

export async function getPublicationRow(env: Env, id: string): Promise<PublicationRow> {
  const row = await findPublicationById(env.DB, id);
  if (!row) throw fail(404, `No publication with id "${id}".`);
  return row;
}

async function createPublication(
  env: Env,
  target: { videoId: string; accountId: string; platform: string; scheduledFor?: string; privacy: PublicationPrivacy; optionsJson: string },
): Promise<PublicationRow> {
  const { videoId, accountId, scheduledFor, privacy, optionsJson } = target;
  // A video can only have one active publication per account (channel); it may go to
  // several channels of the same platform. A queued or stuck one is replaced.
  const account = await findSocialAccountBrief(env.DB, accountId);
  if (!account || account.status === "revoked") throw fail(404, "That account is not connected.");
  if (account.platform !== target.platform) throw fail(400, `That account is on ${account.platform}, not ${target.platform}.`);
  const platform = account.platform;
  const existing = await findActivePublication(env.DB, videoId, accountId);
  if (existing) {
    if (existing.status === "posted") throw fail(409, `This video is already posted on ${account.display_name || platform}.`);
    // queued or posting but stuck — replace it
    await deletePublicationRow(env.DB, existing.id);
  }

  const id = newId("pub");
  await insertPublication(env.DB, { id, videoId, accountId, platform, privacy, optionsJson, scheduledFor: scheduledFor ?? null, createdAt: now() });
  return getPublicationRow(env, id);
}

/** Why a TikTok post cannot go without the person's choices: TikTok's rules forbid an app picking
 *  the audience, interactions or commercial disclosure (docs/platforms/tiktok.md section 2.8). */
export const tiktokNeedsChoices = (videoId: string) =>
  `TikTok needs the person's own choices for this video (who can see it, comments, Duet, Stitch, commercial content); TikTok does not let an app choose them. Send it from the dashboard: Publishing, /publishing?view=ready&send=${videoId}.`;

/** The person's TikTok choices of this video's last post on the channel, or null when they never
 *  made any: a post sent again ("Try again", schedule_video) reuses them. */
export async function earlierTikTokChoices(env: Env, videoId: string, accountId: string): Promise<TikTokPostOptions | null> {
  return parseTikTokPostOptions(parseJson(await findLatestPublicationOptions(env.DB, videoId, accountId), {}));
}

/** A post's privacy and stored settings. A TikTok post sent from the dialog carries the person's
 *  choices, checked here as in the dialog. Without them, a TikTok post sent again reuses the
 *  choices of this video's last post on the channel; with none ever made it is refused. */
async function postSettings(
  env: Env,
  target: { videoId: string; accountId: string; platform: string },
  tiktok: unknown,
): Promise<{ privacy: PublicationPrivacy; optionsJson: string }> {
  if (target.platform !== "tiktok") return { privacy: "public", optionsJson: "{}" };
  if (tiktok === undefined || tiktok === null) {
    const earlier = await earlierTikTokChoices(env, target.videoId, target.accountId);
    if (!earlier) throw fail(400, tiktokNeedsChoices(target.videoId));
    return { privacy: tiktokPublicationPrivacy(earlier.privacy), optionsJson: JSON.stringify(earlier) };
  }
  const problem = tiktokPostProblem(tiktok as TikTokPostDraft);
  const options = parseTikTokPostOptions(tiktok);
  if (problem || !options) throw fail(400, problem ?? "Choose who can see the TikTok post.");
  return { privacy: tiktokPublicationPrivacy(options.privacy), optionsJson: JSON.stringify(options) };
}

/** POST /api/publications: queue the video for each channel, logged. Nothing is uploaded here:
 *  Cloudflare stops waitUntil work ~30 s after the response, which cuts off real uploads. The
 *  publish cron posts every due publication within 5 minutes and may run for up to 15; "Post
 *  now" uploads during its request instead. */
export async function queuePublications(env: Env, videoId: string, targets: unknown, actor: Actor): Promise<PublicationRow[]> {
  if (!videoId) throw fail(400, "Provide videoId.");
  if (!Array.isArray(targets) || !targets.length) throw fail(400, "Provide platforms array.");
  // A creator posts only to the channels of the video's own project.
  const projectId = actor.creatorId ? (await getVideoRow(env, videoId)).project_id : null;
  const created: PublicationRow[] = [];
  for (const raw of targets) {
    const p: Record<string, unknown> = raw && typeof raw === "object" ? { ...raw } : {};
    if (typeof p.platform !== "string" || typeof p.accountId !== "string" || !p.platform || !p.accountId) continue;
    const scheduledFor = typeof p.scheduledFor === "string" ? p.scheduledFor : undefined;
    if (projectId) {
      const account = await getSocialAccountRow(env, p.accountId).catch(() => null);
      if (!account || account.project_id !== projectId)
        throw fail(404, "That channel is not one of this video's project. Connect it on the project's Distribution tab.");
    }
    const { privacy, optionsJson } = await postSettings(env, { videoId, accountId: p.accountId, platform: p.platform }, p.tiktok);
    created.push(await createPublication(env, { videoId, accountId: p.accountId, platform: p.platform, scheduledFor, privacy, optionsJson }));
  }
  await logActivity(env, actor, { action: "created", entityType: "video", entityId: videoId, summary: `Queued ${created.length} publication(s)` });
  return created;
}

/** DELETE /api/publications/:id: remove a stuck or failed publication so a new one can be made. */
export async function deletePublication(env: Env, id: string): Promise<void> {
  const row = await getPublicationRow(env, id);
  if (row.status === "posted") throw fail(409, "Cannot delete a publication that has already been posted.");
  await deletePublicationRow(env.DB, row.id);
}

async function updatePublicationStatus(
  env: Env,
  id: string,
  status: PublicationStatus,
  extra?: { platformPostId?: string; platformUrl?: string; error?: string },
): Promise<void> {
  await updatePublicationStatusRow(env.DB, id, status, {
    platformPostId: extra?.platformPostId ?? null,
    platformUrl: extra?.platformUrl ?? null,
    error: extra?.error ?? null,
    at: now(),
  });
}

// The token can be rejected before its stated expiry (revoked, clock skew): when the
// platform answers 401 and the account can renew itself, renew once and try again.
async function postWithRenewal(env: Env, pub: PublicationRow): Promise<{ postId: string; url: string; videoId: string }> {
  const video = await getVideoRow(env, pub.video_id);
  if (video.status !== "approved" && video.status !== "published") throw new Error("Video must be approved before publishing.");

  // Renew the token first if it has expired or is about to.
  let account = await freshAccessToken(env, await getSocialAccountRow(env, pub.account_id));
  if (!account.access_token_enc) throw new Error("No access token. Connect the account first.");

  const adapter = PLATFORM_ADAPTERS[pub.platform];
  try {
    return { ...(await adapter(env, pub, account, video)), videoId: video.id };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!account.refresh_token_enc || !/\(401\)/.test(message)) throw err;
    account = await freshAccessToken(env, account, true);
    return { ...(await adapter(env, pub, account, video)), videoId: video.id };
  }
}

// Post one publication now. Never throws: always returns the updated row, or null when there is no such publication.
export async function publishVideo(env: Env, publicationId: string): Promise<PublicationRow | null> {
  const pub = await findPublicationById(env.DB, publicationId).catch(() => null);
  if (!pub) return null;
  if (pub.status !== "queued") return pub;

  // Claim it atomically: the cron and a "Post now" click can reach this at the same time,
  // and only one of them may upload, or the video is posted twice.
  if (!(await claimQueuedPublication(env.DB, pub.id, now()))) return getPublicationRow(env, pub.id);

  try {
    const { postId, url, videoId } = await postWithRenewal(env, pub);
    await updatePublicationStatus(env, pub.id, "posted", { platformPostId: postId, platformUrl: url });
    // Mark the video as published once at least one platform succeeds.
    await setApprovedVideoPublished(env, videoId);
    return await getPublicationRow(env, pub.id);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await updatePublicationStatus(env, pub.id, "failed", { error: message.slice(0, 500) });
    // Flag the account only when the platform says its sign-in or permission is the problem; a
    // quota, a limit or a bad file fails this post alone and the channel stays connected.
    if (isAccountProblem(pub.platform, message)) {
      await markSocialAccountError(env, pub.account_id, message.slice(0, 200)).catch(() => null);
    }
    return getPublicationRow(env, pub.id);
  }
}

// A publication stuck in "posting" this long was cut off (the Worker was stopped mid-upload).
const STUCK_AFTER_MS = 30 * 60 * 1000;

// Run by the cron: post every queued publication whose time has come, one at a time,
// and mark publications that were cut off mid-upload as failed so they can be retried.
export async function runDuePublications(env: Env): Promise<{ ran: number; stuck: number }> {
  const ts = now();
  const stuckBefore = new Date(Date.now() - STUCK_AFTER_MS).toISOString();
  const stuck = await failStuckPublications(env.DB, ts, stuckBefore);
  const due = await listDuePublicationIds(env.DB, ts);
  for (const { id } of due) await publishVideo(env, id);
  return { ran: due.length, stuck };
}

// The publications of many videos at once, newest first, for the video lists.
export async function publicationsByVideo(env: Env, videoIds: string[]): Promise<Map<string, PublicationRow[]>> {
  const map = new Map<string, PublicationRow[]>();
  for (const r of await listPublicationsOfVideos(env.DB, videoIds)) {
    const list = map.get(r.video_id) ?? [];
    list.push(r);
    map.set(r.video_id, list);
  }
  return map;
}

/** Whether a publication of the video is still waiting or running. */
/** How many publications of the video are uploading to a platform right now. */
export const countPostingNow = (env: Env, videoId: string): Promise<number> => countPostingPublications(env.DB, videoId);

export const hasBusyPublications = async (env: Env, videoId: string): Promise<boolean> => (await countBusyPublications(env.DB, videoId)) > 0;

/** The account's posted publications that have a platform post id: what a stats read asks the platform about. */
export const listPostedPublications = (env: Env, accountId: string): Promise<{ id: string; platform_post_id: string; posted_at: string | null }[]> =>
  listPostedPublicationRows(env.DB, accountId);

/** After a stats read: which posted publications the platform still returns and which it no longer does. */
export const setPublicationsMissing = (env: Env, found: string[], missing: string[], at: string): Promise<void> =>
  setPublicationsMissingRows(env.DB, found, missing, at);
