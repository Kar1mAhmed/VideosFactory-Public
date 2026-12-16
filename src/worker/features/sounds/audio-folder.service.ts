// The team's audio folder in Google Drive ("VideosFactory"), as the dashboard, the MCP
// tools and signed curl links see it: browse it, play or download any file in it, and
// upload audio into it. integrations/gdrive.ts enforces the lock: every id is checked to sit
// inside that one folder tree, so nothing else in the Drive can be read or written.
import { type DriveItem, UPLOADS_FOLDER, assertInTeamFolder, folderTree, listTeamFolder, teamFolder, uploadToTeamFolder } from "../../integrations/gdrive";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { logActivity } from "../activity";
import { driveCredential, signLink } from "../settings";
import { MAX_FOLDER_UPLOAD, folderUploadName } from "./audio-folder.rules";

export interface FolderPage {
  folder: { id: string; path: string };
  items: DriveItem[];
  nextPageToken: string | null;
}

/** One page of a folder of the team folder (the top folder when `folder` is null). */
export async function browseAudioFolder(env: Env, listing: { folder: string | null; page: string; search: string }): Promise<FolderPage> {
  return listTeamFolder(await driveCredential(env), { folderId: listing.folder, pageToken: listing.page, search: listing.search });
}

/** A file's name, type and size; throws 403 unless it sits inside the team folder. */
export async function audioFolderFile(env: Env, fileId: string): Promise<{ name: string; mimeType: string; size: number | null; parent: string }> {
  return assertInTeamFolder(await driveCredential(env), fileId);
}

/** The folder an upload goes to: the given one (inside the tree), else "uploads". */
export async function uploadTarget(env: Env, folder: string | null | undefined): Promise<string> {
  const credential = await driveCredential(env);
  if (!folder) return teamFolder(credential, UPLOADS_FOLDER);
  const t = await folderTree(credential);
  if (t.folders.has(folder)) return folder;
  const fresh = await folderTree(credential, true);
  if (!fresh.folders.has(folder)) throw fail(403, "Files can only be uploaded into the team's audio folder.");
  return folder;
}

/** An upload as it arrives: the raw request (body and Content-Length), the folder and the file name. */
export interface FolderUpload {
  request: Request;
  folder: string | null | undefined;
  name: string;
}

/** Upload the request body (raw bytes) as one file into the audio folder. */
export async function uploadFolderFile(
  env: Env,
  upload: FolderUpload,
  actor: Actor | null,
): Promise<{ id: string; name: string; size: number; folder: string }> {
  const { request } = upload;
  const { name, contentType } = folderUploadName(upload.name);
  const size = Number(request.headers.get("content-length"));
  if (!Number.isFinite(size) || size <= 0) throw fail(411, "Send the file as the request body with a Content-Length.");
  if (size > MAX_FOLDER_UPLOAD) throw fail(413, "That file is over 95 MB. Zip packs bigger than that are added on the library PC.");
  if (!request.body) throw fail(400, "That file is empty.");
  const target = await uploadTarget(env, upload.folder);
  const f = await uploadToTeamFolder(await driveCredential(env), { folderId: target, name, body: request.body, size, contentType });
  if (actor)
    await logActivity(env, actor, { action: "uploaded", entityType: "audio_folder", entityId: f.id, summary: `Uploaded ${f.name} to the audio folder` });
  return { ...f, folder: target };
}

/** A signed link for curl: download a file ("drive-get") or upload into a folder ("drive-put"), two hours. */
export const audioFolderLink = (env: Env, origin: string, purpose: "drive-get" | "drive-put", id: string) =>
  signLink(env, { origin: origin, purpose: purpose, id: id, minutes: 120, path: purpose === "drive-get" ? "audio-folder/files" : "audio-folder/upload" });
