// The files of voiceovers and videos in R2: uploads through signed links (streamed when large),
// direct uploads straight to R2, posters and preview copies, and serving them with Range. Each
// function takes the row its service already read.
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { randomString } from "../../platform/ids";
import { serveMediaFile } from "../../platform/storage";
import { now } from "../../platform/time";
import { type MediaTable, setMediaFile } from "./media.repo";
import { type VideoRow, setDirectVideoFile, setReplacedVideoFile, setVideoPoster, setVideoPreview } from "./videos.repo";
import type { VoiceoverRow } from "./voiceovers.repo";
import {
  STREAM_ABOVE,
  type UploadFolder,
  UPLOAD_LIMITS,
  checkUploadHeaders,
  directUploadProblem,
  directVideoKey,
  removedFileMessage,
  replacementVideoKey,
  tooBig,
} from "./media.rules";

// Store an uploaded file. Large bodies are streamed straight to R2 so a video
// never has to fit in the Worker's memory.
async function storeUpload(env: Env, folder: UploadFolder, id: string, request: Request): Promise<{ key: string; contentType: string; size: number }> {
  const { type, ext, declared } = checkUploadHeaders(folder, request.headers.get("content-type"), request.headers.get("content-length"));
  const key = `${folder}/${id}-${randomString(8)}.${ext}`;
  if (Number.isFinite(declared) && declared > STREAM_ABOVE && request.body) {
    const put = await env.ASSETS_BUCKET.put(key, request.body, { httpMetadata: { contentType: type } });
    return { key, contentType: type, size: put.size };
  }
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) throw fail(400, "That file is empty.");
  if (bytes.byteLength > UPLOAD_LIMITS[folder]) throw fail(413, tooBig(folder));
  await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  return { key, contentType: type, size: bytes.byteLength };
}

/** The one file of a voiceover or video, through its signed upload link. */
export async function attachFile(env: Env, table: MediaTable, row: VideoRow | VoiceoverRow, request: Request): Promise<{ size: number }> {
  if (row.file_key)
    throw fail(
      409,
      table === "videos"
        ? "This video already has its file. Use replace_video_file to overwrite it."
        : "This already has its file. Register a new one instead of replacing it.",
    );
  const stored = await storeUpload(env, table, row.id, request);
  await setMediaFile(env.DB, table, row.id, stored);
  return { size: stored.size };
}

/** A direct upload at `key`, checked: its type and size, or a refusal (a wrong object is deleted). */
async function checkedDirectUpload(env: Env, key: string): Promise<{ contentType: string; size: number }> {
  const head = await env.ASSETS_BUCKET.head(key);
  if (!head) throw fail(404, "The file is not in storage yet. Run the upload command first, then this one.");
  const problem = directUploadProblem(head.httpMetadata?.contentType, head.size);
  if (problem) {
    await env.ASSETS_BUCKET.delete(key);
    throw fail(415, problem);
  }
  return { contentType: (head.httpMetadata?.contentType ?? "").split(";")[0].trim().toLowerCase(), size: head.size };
}

/** After the session PUT the file to R2 through a presigned link: check it and attach it to the video. */
export async function attachDirectVideo(env: Env, row: VideoRow): Promise<{ size: number }> {
  if (row.file_key) throw fail(409, "This video already has its file. Use replace_video_file to overwrite it.");
  const key = directVideoKey(row.id);
  const file = await checkedDirectUpload(env, key);
  await setDirectVideoFile(env.DB, row.id, key, file.contentType, file.size);
  return { size: file.size };
}

/**
 * The new render in place of the video's file. The row points at the new object first, then the
 * old file, poster and preview copy are deleted from storage: old versions are not kept.
 */
async function swapVideoFile(env: Env, row: VideoRow, file: { key: string; contentType: string; size: number }): Promise<void> {
  await setReplacedVideoFile(env.DB, row.id, file, now());
  const old = [row.file_key, row.poster_key, row.preview_key].filter((k): k is string => Boolean(k) && k !== file.key);
  if (old.length) await env.ASSETS_BUCKET.delete(old);
}

/** A replacement uploaded through the Worker (signed replace link). */
export async function replaceFile(env: Env, row: VideoRow, request: Request): Promise<{ size: number }> {
  const stored = await storeUpload(env, "videos", row.id, request);
  await swapVideoFile(env, row, stored);
  return { size: stored.size };
}

/** A replacement PUT straight to R2 (presigned link from replace_video_file): check it, then swap it in. */
export async function replaceDirectVideo(env: Env, row: VideoRow): Promise<{ size: number }> {
  const key = replacementVideoKey(row.id, row.file_key);
  const file = await checkedDirectUpload(env, key);
  await swapVideoFile(env, row, { key, ...file });
  return { size: file.size };
}

export async function attachPoster(env: Env, row: VideoRow, request: Request): Promise<void> {
  const stored = await storeUpload(env, "posters", row.id, request);
  await setVideoPoster(env.DB, row.id, stored.key, now());
  if (row.poster_key) await env.ASSETS_BUCKET.delete(row.poster_key);
}

/** The small copy that stays playable in the dashboard after the full file is removed. */
export async function attachPreview(env: Env, row: VideoRow, request: Request): Promise<{ size: number }> {
  const stored = await storeUpload(env, "previews", row.id, request);
  await setVideoPreview(env.DB, row.id, stored.key, now());
  if (row.preview_key) await env.ASSETS_BUCKET.delete(row.preview_key);
  return { size: stored.size };
}

/** Deletes a video's full file from storage (the row is updated by its service). */
export const deleteVideoFile = async (env: Env, key: string): Promise<void> => env.ASSETS_BUCKET.delete(key);

/** Deletes objects of a video from storage (R2 deletes up to 1000 keys in one call). */
export const deleteVideoObjects = async (env: Env, keys: string[]): Promise<void> => (keys.length ? env.ASSETS_BUCKET.delete(keys) : undefined);

export const serveVoiceoverFile = (env: Env, row: VoiceoverRow, request: Request, download: boolean) =>
  serveMediaFile(env, request, { key: row.file_key, contentType: row.content_type, name: row.title, download });

/** A video's file; once the full file is removed, the small preview copy plays in its place. */
export function serveVideoFile(env: Env, row: VideoRow, request: Request, download: boolean): Promise<Response> {
  if (!row.file_key && row.preview_key)
    return serveMediaFile(env, request, { key: row.preview_key, contentType: "video/mp4", name: `${row.title}-preview`, download });
  if (!row.file_key && row.file_removed_at) throw fail(410, removedFileMessage(row));
  return serveMediaFile(env, request, { key: row.file_key, contentType: row.content_type, name: row.title, download });
}

/** The signed download link serves the full file only, never the preview. A removed file answers 410 with why, not a bare error. */
export function serveFullVideoFile(env: Env, row: VideoRow, request: Request): Promise<Response> {
  if (!row.file_key && row.file_removed_at) throw fail(410, removedFileMessage(row));
  return serveMediaFile(env, request, { key: row.file_key, contentType: row.content_type, name: row.title, download: true });
}

export const serveVideoPoster = (env: Env, row: VideoRow, request: Request) =>
  serveMediaFile(env, request, { key: row.poster_key, contentType: null, name: `${row.title}-poster`, download: false });
