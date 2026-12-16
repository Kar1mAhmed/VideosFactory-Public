// Scheduling for Claude sessions (schedule_video, list_publications, reschedule_publication,
// cancel_publication): the same publication rows the Publishing page's "Schedule" and "Approve
// and schedule" create (queuePublications), so the publish cron posts them. A slot for "now" is
// uploaded during the call instead, as the page's "Post now" does. On top of what the
// page does, every step here is checked and logged in words, because no person clicks it:
// - approving needs the session to say a person asked for it in chat, and their words;
// - a RED channel is refused unless the session passes the person's override and reason;
// - an AMBER channel is scheduled and its warnings returned.
import type { Platform } from "../../../../shared/domain/platforms";
import { PLATFORMS } from "../../../../shared/domain/platforms";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { now } from "../../platform/time";
import { logActivity } from "../activity";
import { type VideoRow, getVideoRow, removedFileMessage } from "../media";
import { ensureChecks } from "./checks.service";
import { type ChannelHealth, getChannelHealth } from "./health.service";
import { type PublicationListRow, findActivePublication, listPublicationRows, rescheduleQueuedPublication } from "./publications.repo";
import { scheduleInstant, teamTimeLabel } from "./publications.rules";
import {
  type PublicationRow,
  deletePublication,
  earlierTikTokChoices,
  getPublicationRow,
  publishVideo,
  queuePublications,
  tiktokNeedsChoices,
} from "./publications.service";
import { type SocialAccountRow, findSocialAccountById, listProjectSocialAccounts } from "./social.repo";
import { editVideo } from "./video-review.service";

/** A person's say-so that a session passes on: always with the person's own words. */
export interface PersonSaid {
  reason: string;
}

export interface ScheduleInput {
  videoId: string;
  slots: unknown;
  /** Set only when a person asked in chat to approve the video. */
  approve: PersonSaid | null;
  /** Set only when a person asked in chat to post to a RED channel anyway. */
  redOverride: PersonSaid | null;
}

export interface ScheduleResult {
  video: VideoRow;
  approved: boolean;
  publications: PublicationRow[];
  /** Amber reasons, and red ones that were overridden, per channel name. */
  warnings: string[];
}

interface Slot {
  account: SocialAccountRow;
  scheduledFor: string;
  /** "now" (or no time): upload during this call instead of waiting for the cron. */
  now: boolean;
}

const channelLabel = (a: { display_name: string; platform: string }) => `${a.display_name || "Unnamed channel"} (${a.platform})`;

/** The channel a slot names: a social account id, or a platform whose one connected channel in the video's project is meant.
 * For a creator (`creatorId`), a channel named by id must be in the video's project too. */
async function resolveChannel(env: Env, video: VideoRow, ref: string, creatorId?: string): Promise<SocialAccountRow> {
  const r = ref.trim();
  if ((PLATFORMS as readonly string[]).includes(r.toLowerCase())) {
    const platform = r.toLowerCase() as Platform;
    const options = (await listProjectSocialAccounts(env.DB, video.project_id)).filter((a) => a.platform === platform);
    const connected = options.filter((a) => a.status === "connected");
    if (connected.length === 1) return connected[0];
    if (!options.length) throw fail(404, `The video's project has no ${platform} channel. Connect one in Publishing first.`);
    if (!connected.length)
      throw fail(
        409,
        `The project's ${platform} channel is not connected (${options.map((a) => `${channelLabel(a)}: ${a.status}`).join("; ")}). A person reconnects it in Publishing.`,
      );
    throw fail(
      400,
      `The project has ${connected.length} ${platform} channels: name one by its id (${connected.map((a) => `\`${a.id}\` ${a.display_name}`).join(", ")}).`,
    );
  }
  const account = await findSocialAccountById(env.DB, r);
  if (!account || account.status === "revoked" || (creatorId && account.project_id !== video.project_id))
    throw fail(404, `No connected channel "${r}". Use a channel id from get_channel_health or list_publications, or a platform name such as "youtube".`);
  if (account.status !== "connected")
    throw fail(
      409,
      `${channelLabel(account)} is ${account.status}${account.error_message ? `: ${account.error_message}` : ""}. A person reconnects it in Publishing.`,
    );
  return account;
}

/** Reads the slots argument into channels and UTC times. Throws before anything is changed. */
async function readSlots(env: Env, video: VideoRow, raw: unknown, creatorId?: string): Promise<Slot[]> {
  if (!Array.isArray(raw) || !raw.length) throw fail(400, "Give slots: a list of { channel, scheduled_for, time_zone? }.");
  const slots: Slot[] = [];
  const nowMs = Date.now();
  for (const item of raw) {
    const s = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const ref = typeof s.channel === "string" ? s.channel : typeof s.platform === "string" ? s.platform : "";
    if (!ref) throw fail(400, "Each slot needs a channel: a channel id or a platform name.");
    if (s.privacy !== undefined && s.privacy !== "public")
      throw fail(400, "New posts are always public (the dashboard posts nothing else). Leave privacy out or set it to public.");
    const account = await resolveChannel(env, video, ref, creatorId);
    if (slots.some((x) => x.account.id === account.id)) throw fail(400, `${channelLabel(account)} is named twice. One post per channel per video.`);
    const when = typeof s.scheduled_for === "string" ? s.scheduled_for.trim() : "";
    const time = scheduleInstant(when, typeof s.time_zone === "string" ? s.time_zone : undefined, nowMs);
    if ("error" in time) throw fail(400, `${channelLabel(account)}: ${time.error}`);
    slots.push({ account, scheduledFor: time.iso, now: !when || when.toLowerCase() === "now" });
  }
  return slots;
}

/** Refuses what the page would not offer: a platform whose check FAILS, a channel the video is already on or uploading to. */
async function assertPostable(env: Env, video: VideoRow, slots: Slot[]): Promise<void> {
  const checks = await ensureChecks(env, video.id).catch(() => []);
  for (const { account } of slots) {
    if (checks.find((c) => c.platform === account.platform)?.verdict === "fail")
      throw fail(
        409,
        `The ${account.platform} check FAILS for this video, so it cannot go to ${channelLabel(account)}. Read the findings with get_video and fix the video.`,
      );
    const active = await findActivePublication(env.DB, video.id, account.id);
    if (active?.status === "posted") throw fail(409, `This video is already posted on ${channelLabel(account)}.`);
    if (active?.status === "posting") throw fail(409, `This video is uploading to ${channelLabel(account)} right now.`);
  }
}

/** The health of each channel: refuses RED without an override; returns the warnings to report. */
async function checkHealth(
  env: Env,
  accounts: SocialAccountRow[],
  redOverride: PersonSaid | null,
): Promise<{ warnings: string[]; overridden: ChannelHealth[] }> {
  const warnings: string[] = [];
  const red: ChannelHealth[] = [];
  for (const a of accounts) {
    const h = await getChannelHealth(env, a.id);
    if (h.result.status === "red") red.push(h);
    if (h.result.status !== "green") warnings.push(`${channelLabel(a)} is ${h.result.status.toUpperCase()}: ${h.result.reasons.join(" ")}`);
  }
  if (red.length && !redOverride)
    throw fail(
      409,
      `Refused: ${red.map((h) => `${channelLabel(h.account)} is RED (${h.result.reasons.join(" ")})`).join("; ")}. Tell the person why. Only if they still want it posted, call again with override_red_health true and their words in override_reason.`,
    );
  return { warnings, overridden: red };
}

function personSaid(flag: unknown, reason: unknown, what: string): PersonSaid | null {
  if (flag !== true) return null;
  const words = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  if (words.length < 3) throw fail(400, `${what} needs the person's own words from the chat in the reason.`);
  return { reason: words };
}

/** Reads the approval flag and reason a tool received. */
export const approvalFrom = (flag: unknown, reason: unknown) => personSaid(flag, reason, "Approving");
/** Reads the RED override flag and reason a tool received. */
export const redOverrideFrom = (flag: unknown, reason: unknown) => personSaid(flag, reason, "Overriding a RED channel");

/** schedule_video: checks everything first, then approves (when asked) and queues one publication per slot. */
export async function scheduleVideo(env: Env, input: ScheduleInput, actor: Actor): Promise<ScheduleResult> {
  const video = await getVideoRow(env, input.videoId);
  if (video.status === "draft") throw fail(409, "This video is a draft. Move it to review with update_video, and a person approves it.");
  const needsApproval = video.status === "review";
  if (needsApproval && !input.approve)
    throw fail(
      409,
      "This video is in review, not approved. A person approves it in Publishing; or, only when the person asked you in chat to approve it, pass approved_by_person true with their words in approval_reason.",
    );
  if (!video.file_key) throw fail(409, video.file_removed_at ? removedFileMessage(video) : "This video has no file uploaded, so there is nothing to post.");

  const slots = await readSlots(env, video, input.slots, actor.creatorId);
  await assertPostable(env, video, slots);
  // TikTok: only the person's own choices, made for this video in the send dialog (reused here).
  for (const s of slots)
    if (s.account.platform === "tiktok" && !(await earlierTikTokChoices(env, video.id, s.account.id)))
      throw fail(409, `Refused ${channelLabel(s.account)}: ${tiktokNeedsChoices(video.id)} Leave it out of the slots to schedule the other channels.`);
  const { warnings, overridden } = await checkHealth(
    env,
    slots.map((s) => s.account),
    input.redOverride,
  );

  let approved = false;
  if (needsApproval && input.approve) {
    await editVideo(env, { id: video.id, fields: { status: "approved" } }, actor);
    await logActivity(env, actor, {
      action: "saved",
      entityType: "video",
      entityId: video.id,
      projectId: video.project_id,
      summary: `Approved ${video.title} because a person asked in chat: "${input.approve.reason}"`,
    });
    approved = true;
  }
  for (const h of overridden)
    await logActivity(env, actor, {
      action: "saved",
      entityType: "video",
      entityId: video.id,
      projectId: video.project_id,
      summary: `Scheduled ${video.title} on ${channelLabel(h.account)} although it is RED (${h.result.reasons.join(" ")}), because a person said: "${input.redOverride?.reason ?? ""}"`,
    });

  const queued = await queuePublications(
    env,
    video.id,
    slots.map((s) => ({ platform: s.account.platform, accountId: s.account.id, scheduledFor: s.scheduledFor })),
    actor,
  );
  // "now" slots upload here, one after another, while the call is open (the cron would wait up
  // to 5 minutes). publishVideo claims the row first, so the cron never posts it twice.
  const publications: PublicationRow[] = [];
  for (const pub of queued) {
    const nowSlot = slots.some((s) => s.now && s.account.id === pub.account_id);
    publications.push(nowSlot ? ((await publishVideo(env, pub.id)) ?? pub) : pub);
  }
  await logActivity(env, actor, {
    action: "created",
    entityType: "video",
    entityId: video.id,
    projectId: video.project_id,
    summary: `Scheduled ${video.title}: ${slots.map((s) => `${channelLabel(s.account)} at ${teamTimeLabel(s.scheduledFor)}`).join("; ")}`,
  });
  return { video: await getVideoRow(env, video.id), approved, publications, warnings };
}

/** list_publications: a project's or a video's publications, newest schedule first. */
export async function listPublications(env: Env, filter: { projectId?: string; videoId?: string; status?: string }, limit = 50): Promise<PublicationListRow[]> {
  if (!filter.projectId && !filter.videoId) throw fail(400, "Give a project or a video.");
  return listPublicationRows(env.DB, filter, Math.min(Math.max(limit, 1), 200));
}

/** reschedule_publication: a queued publication gets a new time; the channel's health is read again. */
export async function reschedulePublication(
  env: Env,
  input: { id: string; scheduledFor: string; timeZone?: string; redOverride: PersonSaid | null },
  actor: Actor,
): Promise<{ publication: PublicationRow; warnings: string[] }> {
  const pub = await getPublicationRow(env, input.id);
  if (pub.status !== "queued") throw fail(409, `This publication is ${pub.status}; only a queued one can be moved.`);
  const time = scheduleInstant(input.scheduledFor, input.timeZone, Date.now());
  if ("error" in time) throw fail(400, time.error);
  const account = await findSocialAccountById(env.DB, pub.account_id);
  if (!account) throw fail(404, "The publication's channel no longer exists.");
  const { warnings, overridden } = await checkHealth(env, [account], input.redOverride);
  if (!(await rescheduleQueuedPublication(env.DB, pub.id, time.iso, now())))
    throw fail(409, "The publication started posting meanwhile; it can no longer be moved.");
  const video = await getVideoRow(env, pub.video_id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "video",
    entityId: video.id,
    projectId: video.project_id,
    summary: `Moved the post of ${video.title} on ${channelLabel(account)} from ${teamTimeLabel(pub.scheduled_for)} to ${teamTimeLabel(time.iso)}${overridden.length ? `, although the channel is RED, because a person said: "${input.redOverride?.reason ?? ""}"` : ""}`,
  });
  return { publication: await getPublicationRow(env, pub.id), warnings };
}

/** cancel_publication: removes a queued (or failed) publication, as the page's Cancel does. */
export async function cancelPublication(env: Env, id: string, actor: Actor): Promise<PublicationRow> {
  const pub = await getPublicationRow(env, id);
  if (pub.status === "posting") throw fail(409, "This publication is uploading right now and cannot be cancelled.");
  await deletePublication(env, pub.id); // refuses a posted one
  const video = await getVideoRow(env, pub.video_id);
  await logActivity(env, actor, {
    action: "removed",
    entityType: "video",
    entityId: video.id,
    projectId: video.project_id,
    summary: `Cancelled the ${pub.status} post of ${video.title} on ${pub.account_name || pub.platform}${pub.scheduled_for ? ` (was ${teamTimeLabel(pub.scheduled_for)})` : ""}`,
  });
  return pub;
}
