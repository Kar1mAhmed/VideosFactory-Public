// Rendered videos: registered by a Claude session with their script, sounds, images and
// captions, edited in review, archived; and the few changes other features make to a video
// (its status as it is posted, its source, its file removed). The steps that also need
// publishing or sources are composed in publishing/video-review.service.ts.
import { VIDEO_STATUSES } from "../../../../shared/contracts/media";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { assertProducible, linkProduction } from "../scripts";
import { loadStyle } from "../styles";
import {
  attachDirectVideo,
  attachFile,
  attachPoster,
  attachPreview,
  deleteVideoFile,
  deleteVideoObjects,
  replaceDirectVideo,
  replaceFile,
} from "./media.files";
import { archiveMediaRow } from "./media.repo";
import {
  type VideoOfSourceRow,
  type VideoRow,
  countProjectVideosByStatus,
  countProjectVideosOnDay,
  countVideosWithRemovedFile,
  findActiveVideoProject,
  findVideoById,
  findVideoSourceId,
  insertVideo,
  listRecentVideoScripts,
  listVideoScriptsByIds,
  listPublishedVideosWithFile,
  listVideoRows,
  listVideosOfSource,
  markApprovedVideoPublished,
  markVideoFileRemoved,
  markVideoFilesCleaned,
  markVideoPublished,
  restoreVideoStatusBeforePublished,
  setVideoRender,
  setVideoSource,
  updateVideoDetails,
} from "./videos.repo";
import { captionsOf, longText, num, slugListOf, statusFilter, statusOf } from "./media.rules";
import { getVoiceoverRow, linkVoiceoverToVideo } from "./voiceovers.service";

/** Videos by project and status; `projectIds` limits them to those projects (a creator's own). */
export const listVideos = (env: Env, filter: { projectId?: string; projectIds?: string[]; status?: string } = {}): Promise<VideoRow[]> =>
  listVideoRows(env.DB, { projectId: filter.projectId, projectIds: filter.projectIds, status: statusFilter(filter.status) });

export async function getVideoRow(env: Env, id: string): Promise<VideoRow> {
  const row = await findVideoById(env.DB, id);
  if (!row) throw fail(404, `No video with the id "${id}".`);
  return row;
}

/** The name and version of the project's style when the video is made, or none. */
async function styleOfProject(env: Env, styleId: string | null): Promise<{ name: string; version: number | null }> {
  if (!styleId) return { name: "", version: null };
  const style = await loadStyle(env, styleId).catch(() => null);
  return style ? { name: style.style.name, version: style.version } : { name: "", version: null };
}

export async function createVideo(env: Env, input: Record<string, unknown>, actor: Actor): Promise<VideoRow> {
  const project = await getProjectRow(env, text(input.project, 80));
  const title = text(input.title, 140);
  if (!title) throw fail(400, "Give the video a title.");
  const style = await styleOfProject(env, project.style_id);
  const voiceoverId = text(input.voiceover, 40) || null;
  const voiceover = voiceoverId ? await getVoiceoverRow(env, voiceoverId) : null;
  // The script comes from the call, or from the voiceover that was made from it.
  const scriptId = text(input.scriptId, 60) || voiceover?.script_id || null;
  if (scriptId) await assertProducible(env, scriptId);
  const id = newId("vid");
  await insertVideo(env.DB, {
    id,
    project_id: project.id,
    title,
    description: text(input.description, 1000),
    script: longText(input.script),
    status: statusOf(input.status, "review"),
    duration_ms: num(input.durationMs, 1, 3_600_000),
    width: num(input.width, 16, 8192),
    height: num(input.height, 16, 8192),
    fps: num(input.fps, 1, 240),
    voiceover_id: voiceoverId,
    script_id: scriptId,
    style_name: style.name,
    style_version: style.version,
    sounds_json: slugListOf(input.sounds),
    images_json: slugListOf(input.images),
    captions_json: captionsOf(input.captions),
    notes: text(input.notes, 2000),
    created_by: actor.id,
    created_at: now(),
  });
  if (voiceoverId) await linkVoiceoverToVideo(env, voiceoverId, id);
  if (scriptId) await linkProduction(env, { scriptId, kind: "video", mediaId: id, projectId: project.id });
  return getVideoRow(env, id);
}

export async function updateVideo(env: Env, id: string, input: Record<string, unknown>): Promise<VideoRow> {
  const row = await getVideoRow(env, id);
  const has = (k: string) => input[k] !== undefined;
  const title = has("title") ? text(input.title, 140) : row.title;
  if (!title) throw fail(400, "Give the video a title.");
  if (has("status") && !(VIDEO_STATUSES as readonly unknown[]).includes(input.status)) throw fail(400, `Status must be one of: ${VIDEO_STATUSES.join(", ")}.`);
  await updateVideoDetails(
    env.DB,
    row.id,
    {
      title,
      description: has("description") ? text(input.description, 1000) : row.description,
      script: has("script") && typeof input.script === "string" ? longText(input.script) : row.script,
      status: statusOf(input.status, row.status),
      duration_ms: has("durationMs") ? num(input.durationMs, 1, 3_600_000) : row.duration_ms,
      fps: has("fps") ? num(input.fps, 1, 240) : row.fps,
      sounds_json: has("sounds") ? slugListOf(input.sounds) : row.sounds_json,
      images_json: has("images") ? slugListOf(input.images) : (row.images_json ?? "[]"),
      captions_json: has("captions") ? captionsOf(input.captions) : (row.captions_json ?? "{}"),
      notes: has("notes") ? text(input.notes, 2000) : row.notes,
    },
    now(),
  );
  return getVideoRow(env, id);
}

/** Take a video off the dashboard (posts already on the platforms are not touched). Logged. */
export async function removeVideo(env: Env, id: string, actor: Actor): Promise<void> {
  const row = await getVideoRow(env, id);
  if (!(await archiveMediaRow(env.DB, "videos", row.id, now()))) throw fail(404, "Nothing with that id.");
  await logActivity(env, actor, {
    action: "removed",
    entityType: "video",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the video ${row.title}`,
  });
}

// ---- what publishing and sources change on a video ----

/** Live on a platform: published, whatever it was. */
export const setVideoPublished = async (env: Env, id: string): Promise<void> => void (await markVideoPublished(env.DB, id, now()));

/** After the first successful post: only an approved video becomes published. */
export const setApprovedVideoPublished = async (env: Env, id: string): Promise<void> => void (await markApprovedVideoPublished(env.DB, id, now()));

/** Live nowhere any more: a published video goes back to the status it had before (approved when that is unknown). */
export const setVideoUnpublished = async (env: Env, id: string): Promise<void> => void (await restoreVideoStatusBeforePublished(env.DB, id, now()));

/** The source package (and version) the video was built from. */
export const linkSourceToVideo = async (env: Env, id: string, source: { id: string; version: number }): Promise<void> =>
  void (await setVideoSource(env.DB, id, source, now()));

/** Deletes the full file from storage and records it; the poster and the preview stay. The caller decides whether it may go. */
export async function deleteStoredVideoFile(env: Env, video: { id: string; file_key: string }): Promise<void> {
  await deleteVideoFile(env, video.file_key);
  await markVideoFileRemoved(env.DB, video.id, now());
}

/** Published videos that still have a file in storage, oldest first: what the storage cleanup looks at. */
export const listPublishedVideosWithFiles = (env: Env, limit: number): Promise<VideoRow[]> => listPublishedVideosWithFile(env.DB, limit);

/**
 * The storage cleanup deletes the video's objects: the row is marked first (only while it still
 * has that file), then the objects are deleted from storage, so a failure leaves an unused object
 * behind and never a video that claims a file it does not have. The caller decided that they may
 * go. Answers false, deleting nothing, when the video changed meanwhile.
 */
export async function deleteVideoObjectsAfterPublishing(
  env: Env,
  video: { id: string; file: string; poster: string | null; preview: string | null },
): Promise<boolean> {
  const changed = await markVideoFilesCleaned(env.DB, video.id, {
    fileKey: video.file,
    clearPoster: Boolean(video.poster),
    clearPreview: Boolean(video.preview),
    at: now(),
  });
  if (!changed) return false;
  await deleteVideoObjects(
    env,
    [video.file, video.poster, video.preview].filter((k): k is string => Boolean(k)),
  );
  return true;
}

// ---- files through signed links ----

/** The video's file through its signed upload link (the platform checks are run again by publishing). */
export async function attachVideoFile(env: Env, id: string, request: Request): Promise<{ size: number }> {
  return attachFile(env, "videos", await getVideoRow(env, id), request);
}

/** After a direct upload to R2 (presigned link from add_video): check the object and attach it. */
export async function attachDirectUpload(env: Env, id: string): Promise<{ size: number }> {
  return attachDirectVideo(env, await getVideoRow(env, id));
}

/** A new render's file in place of the current one, through the signed replace link. The caller checks that it may be replaced. */
export const replaceVideoFile = (env: Env, row: VideoRow, request: Request): Promise<{ size: number }> => replaceFile(env, row, request);

/** After a replacement was PUT straight to R2: check it and swap it in. The caller checks that it may be replaced. */
export const replaceDirectUpload = (env: Env, row: VideoRow): Promise<{ size: number }> => replaceDirectVideo(env, row);

/** What a new render changes besides the details: the voiceover it uses (linked both ways) and its frame size. */
export async function setRenderDetails(env: Env, id: string, input: { voiceover?: unknown; width?: unknown; height?: unknown }): Promise<void> {
  const voiceoverId = text(input.voiceover, 40) || null;
  if (voiceoverId) await getVoiceoverRow(env, voiceoverId); // 404 when there is no such voiceover
  const width = num(input.width, 16, 8192);
  const height = num(input.height, 16, 8192);
  if (!voiceoverId && width === null && height === null) return;
  await setVideoRender(env.DB, id, { voiceover_id: voiceoverId, width, height }, now());
  if (voiceoverId) await linkVoiceoverToVideo(env, voiceoverId, id);
}

export async function uploadPoster(env: Env, id: string, request: Request): Promise<void> {
  await attachPoster(env, await getVideoRow(env, id), request);
}

/** The small copy that stays playable in the dashboard after the full file is removed. */
export async function uploadPreview(env: Env, id: string, request: Request): Promise<{ size: number }> {
  return attachPreview(env, await getVideoRow(env, id), request);
}

/** The titles and scripts of the project's latest other videos, newest first (the originality check). */
/** The title and script of each of these videos, for the channel health originality score. */
export const videoScripts = (env: Env, ids: string[]) => listVideoScriptsByIds(env.DB, ids);

export const recentVideoScripts = (env: Env, q: { projectId: string; exceptVideoId: string; limit: number }) => listRecentVideoScripts(env.DB, q);

/** How many videos the project made on one day ("YYYY-MM-DD") (the volume check). */
export const countVideosOnDay = (env: Env, projectId: string, day: string): Promise<number> => countProjectVideosOnDay(env.DB, projectId, day);

/** How many of the project's videos are in each status. */
export const countVideosByStatus = (env: Env, projectId: string): Promise<{ status: string; n: number }[]> => countProjectVideosByStatus(env.DB, projectId);

// ---- what sources read about the videos made from a package ----

/** A live video's id and project, or null. */
export const findActiveVideo = (env: Env, id: string): Promise<{ id: string; project_id: string } | null> => findActiveVideoProject(env.DB, id);

/** The source a live video was made from (null when it has none), or null when there is no such video. */
export const findVideoSource = (env: Env, id: string): Promise<{ source_id: string | null } | null> => findVideoSourceId(env.DB, id);

/** How many live videos of the package have had their file removed (the package is their only copy). */
export const countVideosWithoutFile = async (env: Env, sourceId: string): Promise<number> => (await countVideosWithRemovedFile(env.DB, sourceId))?.n ?? 0;

/** The live videos rendered from a package, oldest first. */
export const listVideosOfPackage = (env: Env, sourceId: string): Promise<VideoOfSourceRow[]> => listVideosOfSource(env.DB, sourceId);
