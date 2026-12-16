// The audio files of the sound library: storing an upload in R2 under its hash, attaching it to
// a sound, and playing or downloading it. Files live in R2 under audio/<sha256>.<ext>, or in
// Google Drive (drive/<file id>.<ext>, the bulk library), served through integrations/gdrive.ts.
import type { StoredAudio } from "../../../../shared/contracts/sounds";
import { LIBRARY_FOLDER, driveFile, teamFolder, uploadToTeamFolder } from "../../integrations/gdrive";
import { sha256Hex } from "../../platform/crypto";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { serveRanged } from "../../platform/storage";
import { now } from "../../platform/time";
import { driveCredential, keysOf } from "../settings";
import { type SoundRow, setSoundFile } from "./sounds.repo";
import { AUDIO_TYPES, DRIVE_KEY, MAX_AUDIO } from "./sounds.rules";
import { forgetSoundVocabulary, getSoundRow } from "./sounds.service";

/** The name a sound's file is downloaded under: its slug and the stored extension. */
export const soundFileName = (row: Pick<SoundRow, "slug" | "file_key">) => `${row.slug}.${(row.file_key ?? "x.mp3").split(".").pop()}`;

// Put the bytes in R2 under their hash. Uploading the same file twice is harmless.
export async function storeAudio(env: Env, bytes: ArrayBuffer, contentType: string): Promise<StoredAudio> {
  const type = contentType.split(";")[0].trim().toLowerCase();
  const ext = AUDIO_TYPES[type];
  if (!ext) throw fail(415, "Upload an MP3, WAV, OGG, M4A, AAC or FLAC file.");
  if (!bytes.byteLength) throw fail(400, "That file is empty.");
  if (bytes.byteLength > MAX_AUDIO) throw fail(413, "That file is over 30 MB. Export a smaller one.");
  const key = `audio/${await sha256Hex(bytes)}.${ext}`;
  if (!(await env.ASSETS_BUCKET.head(key))) await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  return { key, contentType: type, size: bytes.byteLength };
}

/** Where a new sound's file goes: the team's Drive folder (library) when Google Drive is connected, otherwise R2. */
async function storeSoundFile(env: Env, row: SoundRow, file: { bytes: ArrayBuffer; contentType: string }): Promise<StoredAudio> {
  const { bytes, contentType } = file;
  const type = contentType.split(";")[0].trim().toLowerCase();
  const ext = AUDIO_TYPES[type];
  if (!ext) throw fail(415, "Upload an MP3, WAV, OGG, M4A, AAC or FLAC file.");
  if (!bytes.byteLength) throw fail(400, "That file is empty.");
  if (bytes.byteLength > MAX_AUDIO) throw fail(413, "That file is over 30 MB. Export a smaller one.");
  const [drive] = await keysOf(env, "gdrive");
  if (!drive) return storeAudio(env, bytes, contentType);
  const folder = await teamFolder(drive.value, LIBRARY_FOLDER);
  const f = await uploadToTeamFolder(drive.value, { folderId: folder, name: `${row.id}.${ext}`, body: bytes, size: bytes.byteLength, contentType: type });
  return { key: `drive/${f.id}.${ext}`, contentType: type, size: f.size };
}

/** The upload through a sound's signed link. A sound takes its file once; a new file is a new sound. The sound is looked up before the body is read (`bytes` is called only then). */
export async function uploadSoundFile(env: Env, upload: { sound: string; bytes: () => Promise<ArrayBuffer>; contentType: string }): Promise<SoundRow> {
  const { sound: idOrSlug, contentType } = upload;
  const row = await getSoundRow(env, idOrSlug);
  if (row.file_key) throw fail(409, "This sound already has its file. Add a new sound instead of replacing one.");
  const stored = await storeSoundFile(env, row, { bytes: await upload.bytes(), contentType: contentType });
  await setSoundFile(env.DB, row.id, stored, now());
  await forgetSoundVocabulary(env);
  return getSoundRow(env, row.id);
}

const fileHeaders = (row: SoundRow, download: boolean) =>
  new Headers({
    "content-type": row.content_type ?? "audio/mpeg",
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=86400",
    "x-content-type-options": "nosniff",
    "content-disposition": `${download ? "attachment" : "inline"}; filename="${soundFileName(row)}"`,
  });

// Send the file, honouring Range so the browser's player can seek.
export async function serveSound(env: Env, idOrSlug: string, request: Request, download: boolean): Promise<Response> {
  const row = await getSoundRow(env, idOrSlug);
  if (!row.file_key) throw fail(404, "This sound has no file yet.");
  if (DRIVE_KEY.test(row.file_key)) {
    // Library files kept in Google Drive: pass the bytes (and Drive's range answer) through.
    const fileId = row.file_key.slice("drive/".length).replace(/\.[a-z0-9]+$/, "");
    const res = await driveFile(await driveCredential(env), fileId, request.headers.get("range"));
    const headers = fileHeaders(row, download);
    for (const h of ["content-length", "content-range"]) {
      const v = res.headers.get(h);
      if (v) headers.set(h, v);
    }
    return new Response(res.body, { status: res.status === 206 ? 206 : 200, headers });
  }
  return serveRanged(env, request, { key: row.file_key, missing: "The file for this sound is missing from storage.", headers: fileHeaders(row, download) });
}
