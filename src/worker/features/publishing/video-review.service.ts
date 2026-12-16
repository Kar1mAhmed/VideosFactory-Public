// The steps of a video that need media, publishing and sources together: registering one for
// review (captions for the platforms the project posts to, a saved source, the platform checks),
// revising and editing it, uploading its file (which runs the checks again), removing its file
// once it is published, replacing its file with a new render, and the lists that show where each video is posted. Publishing builds
// on media, so these live here; media's routes and tools call them.
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { sizeInBytes } from "../../platform/format";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import {
  NO_SOURCE,
  type VideoRow,
  attachDirectUpload,
  attachVideoFile,
  checkCaptionsForReview,
  createVideo,
  deleteStoredVideoFile,
  getVideoRow,
  listVideos,
  replaceDirectUpload,
  replaceRefusal,
  replaceVideoFile,
  setRenderDetails,
  updateVideo,
} from "../media";
import { linkVideoSource, loadSource } from "../sources";
import { ensureChecks, runChecks } from "./checks.service";
import { countPostingNow, hasBusyPublications } from "./publications.service";
import { type VideoWithState, checkManualStatus, countLivePostsOf, publishStates, videoWithState } from "./publish-state.service";
import { projectPlatforms } from "./social.service";

/** Refuses a video for review without a caption for each platform the project posts to. */
async function assertCaptions(env: Env, projectId: string, captions: unknown): Promise<void> {
  checkCaptionsForReview(await projectPlatforms(env, projectId), captions);
}

/** Videos with where each is posted, per platform (shared/domain/publishing.ts), so every list shows the same answer. */
async function withPublishState(env: Env, rows: VideoRow[]): Promise<VideoWithState[]> {
  const states = await publishStates(
    env,
    rows.map((r) => ({ id: r.id, projectId: r.project_id })),
  );
  return rows.map((row) => {
    // publishStates answers for every video it is given; a missing one would be a bug there.
    const state = states.get(row.id);
    if (!state) throw new Error(`No publish state for ${row.id}`);
    return { row, state };
  });
}

export async function listVideosWithState(env: Env, filter: { projectId?: string; projectIds?: string[]; status?: string }): Promise<VideoWithState[]> {
  return withPublishState(env, await listVideos(env, filter));
}

/** The newest `n` videos with where each is posted, and how many match in all (list_videos). */
export async function listNewestVideosWithState(
  env: Env,
  filter: { projectId?: string; status?: string; n: number },
): Promise<{ total: number; videos: VideoWithState[] }> {
  const all = await listVideos(env, { projectId: filter.projectId, status: filter.status });
  if (!all.length) return { total: 0, videos: [] };
  return { total: all.length, videos: await withPublishState(env, all.slice(0, filter.n)) };
}

export async function getVideoWithState(env: Env, id: string): Promise<VideoWithState> {
  return videoWithState(env, await getVideoRow(env, id));
}

type SourceLink = { sourceId: string; version: number } | null;

/** add_video: captions and a saved source of the same project before review, then checks. `source` is a source id or "". */
export async function registerVideo(
  env: Env,
  input: { projectId: string; fields: Record<string, unknown>; source: string },
  actor: Actor,
): Promise<{ row: VideoRow; link: SourceLink }> {
  const { projectId, fields, source } = input;
  const status = fields.status === "draft" ? "draft" : "review";
  if (status === "review") await assertCaptions(env, projectId, fields.captions);
  if (!source && status === "review") throw fail(400, NO_SOURCE);
  if (source && (await loadSource(env, source)).source.project_id !== projectId) throw fail(400, "That source belongs to another project.");
  const row = await createVideo(env, { ...fields, project: projectId, status }, actor);
  const link = source ? await linkVideoSource(env, row.id, source) : null;
  await logActivity(env, actor, {
    action: "created",
    entityType: "video",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Made the video ${row.title}`,
  });
  if (row.status === "review") await ensureChecks(env, row.id).catch(() => null);
  return { row, link };
}

/**
 * update_video: change details, link a source, or move between draft and review (which needs
 * the captions and a source). `fields` uses the dashboard's field names; `source` is a source id or "".
 */
export async function reviseVideo(
  env: Env,
  input: { id: string; fields: Record<string, unknown>; source: string },
  actor: Actor,
): Promise<{ row: VideoRow; link: SourceLink }> {
  const { fields, source } = input;
  if (fields.status !== undefined && fields.status !== "draft" && fields.status !== "review")
    throw fail(
      400,
      "A session can set a video to draft or review. A person approves it in the dashboard, and it turns published by itself once it is posted on a platform.",
    );
  if (!Object.keys(fields).length && !source) throw fail(400, "Say what to change.");
  const before = await getVideoRow(env, input.id);
  const toReview = fields.status === "review" && before.status === "draft";
  if (toReview) await assertCaptions(env, before.project_id, "captions" in fields ? fields.captions : parseJson(before.captions_json ?? "{}", {}));
  const link = source ? await linkVideoSource(env, before.id, source) : null;
  if (toReview && !link && !before.source_id) throw fail(400, NO_SOURCE);
  const row = Object.keys(fields).length ? await updateVideo(env, before.id, fields) : await getVideoRow(env, before.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "video",
    entityId: row.id,
    projectId: row.project_id,
    summary: link ? `Linked ${row.title} to its source ${link.sourceId} v${link.version}` : `Updated the video ${row.title}`,
  });
  return { row, link };
}

/** PATCH /api/videos/:id: a person edits a video; published follows the platforms. */
export async function editVideo(env: Env, input: { id: string; fields: Record<string, unknown> }, actor: Actor): Promise<VideoRow> {
  const before = await getVideoRow(env, input.id);
  await checkManualStatus(env, before.id, input.fields.status, before.status);
  const row = await updateVideo(env, before.id, input.fields);
  if (row.status === "review" && row.status !== before.status) await ensureChecks(env, row.id).catch(() => null);
  if (row.status !== before.status)
    await logActivity(env, actor, {
      action: "saved",
      entityType: "video",
      entityId: row.id,
      projectId: row.project_id,
      summary: `Marked the video ${row.title} as ${row.status}`,
    });
  return row;
}

/** The video's file through its signed upload link. */
export async function uploadVideoFile(env: Env, id: string, request: Request): Promise<{ size: number }> {
  const saved = await attachVideoFile(env, id, request);
  // The file changing makes every stored platform verdict stale: the gate
  // now knows the size, the codec and that there is something to publish.
  await runChecks(env, id).catch(() => null);
  return saved;
}

/** After a direct upload to R2 (presigned link from add_video): check the object, attach it, check again. */
export async function completeDirectUpload(env: Env, id: string): Promise<{ size: number }> {
  const done = await attachDirectUpload(env, id);
  // Same as an upload through the Worker: the checks made at add_video saw no file, so run them again.
  await runChecks(env, id).catch(() => null);
  return done;
}

/**
 * Delete the MP4 only, to free storage: the video stays with its poster, preview, source and
 * posts. Allowed only when the video is published and its source package is saved, so it can be
 * rendered again, and no publication of it is waiting or running.
 */
export async function removeVideoFileOnly(env: Env, id: string, actor: Actor): Promise<VideoRow> {
  const v = await getVideoRow(env, id);
  if (!v.file_key) throw fail(409, "This video has no file to remove.");
  if (v.status !== "published") throw fail(409, "Only a published video's file can be removed. Publish it first.");
  if (!v.source_id) throw fail(409, "This video has no saved source, so its file is the only copy. Ask Claude to save the source first.");
  await loadSource(env, v.source_id, v.source_version ?? undefined); // throws if the version has no files
  if (await hasBusyPublications(env, v.id)) throw fail(409, "A publication of this video is still waiting or running. Remove the file after it finishes.");
  await deleteStoredVideoFile(env, { id: v.id, file_key: v.file_key });
  await logActivity(env, actor, {
    action: "removed",
    entityType: "video",
    entityId: v.id,
    projectId: v.project_id,
    summary: `Removed the file of ${v.title} (${sizeInBytes(v.size)}); its source is kept`,
  });
  return getVideoRow(env, v.id);
}

// ---- replacing a video's file with a new render (replace_video_file) ----

/** Refuses when the video is posted anywhere or uploading now (media.rules.ts replaceRefusal). */
async function assertReplaceable(env: Env, v: VideoRow): Promise<void> {
  const [livePosts, postingNow] = await Promise.all([countLivePostsOf(env, v.id), countPostingNow(env, v.id)]);
  const refusal = replaceRefusal({ status: v.status, livePosts, postingNow, fileRemoved: !v.file_key && Boolean(v.file_removed_at) });
  if (refusal) throw fail(409, refusal);
}

/**
 * replace_video_file, first step: check the video may get a new file, save what changed with the
 * new render (details through updateVideo, the source version, the voiceover, the frame size) and
 * log why. The upload links come from the tool; the file is swapped in when the upload lands.
 * The status is kept: a video in review stays in review, an approved one stays approved.
 */
export async function prepareVideoReplace(
  env: Env,
  input: { id: string; reason: unknown; fields: Record<string, unknown>; render: { voiceover?: unknown; width?: unknown; height?: unknown }; source: string },
  actor: Actor,
): Promise<{ row: VideoRow; link: SourceLink }> {
  const reason = text(input.reason, 300);
  if (!reason) throw fail(400, "Say in one line why the file is replaced (`reason`): it goes in the video's history.");
  const before = await getVideoRow(env, input.id);
  await assertReplaceable(env, before);
  if (before.status === "review" && "captions" in input.fields) await assertCaptions(env, before.project_id, input.fields.captions);
  const link = input.source ? await linkVideoSource(env, before.id, input.source) : null;
  await setRenderDetails(env, before.id, input.render);
  const row = Object.keys(input.fields).length ? await updateVideo(env, before.id, input.fields) : await getVideoRow(env, before.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "video",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Replacing the file of ${row.title}${link ? ` with a render of source ${link.sourceId} v${link.version}` : ""}: ${reason}`,
  });
  return { row, link };
}

// The upload arrives on a signed link, without a signed-in person: the activity says it came from the upload.
const UPLOAD_ACTOR: Actor = { kind: "system", id: null, name: "Video upload" };

/** Logs the swap and runs the platform checks again on the new file. */
async function afterReplace(env: Env, v: VideoRow, size: number): Promise<void> {
  await runChecks(env, v.id).catch(() => null);
  await logActivity(env, UPLOAD_ACTOR, {
    action: "saved",
    entityType: "video",
    entityId: v.id,
    projectId: v.project_id,
    summary: `Replaced the file of ${v.title} with the new upload (${sizeInBytes(size)}); the old file, poster and preview were deleted`,
  });
}

/** The new render through the signed replace link (uploads through the Worker). */
export async function uploadReplacementFile(env: Env, id: string, request: Request): Promise<{ size: number }> {
  const v = await getVideoRow(env, id);
  await assertReplaceable(env, v);
  const saved = await replaceVideoFile(env, v, request);
  await afterReplace(env, v, saved.size);
  return saved;
}

/** After the new render was PUT straight to R2: check it, swap it in, check again. */
export async function completeReplacementUpload(env: Env, id: string): Promise<{ size: number }> {
  const v = await getVideoRow(env, id);
  await assertReplaceable(env, v);
  const done = await replaceDirectUpload(env, v);
  await afterReplace(env, v, done.size);
  return done;
}
