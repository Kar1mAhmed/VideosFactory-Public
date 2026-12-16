// Pure rules of the team's audio folder in Google Drive: which files people may add, under
// what name, and how big. No I/O; the Drive calls are in integrations/gdrive.ts and the use
// cases in audio-folder.service.ts. Unit-tested in audio-folder.rules.test.ts.
import { fail } from "../../platform/errors";

/** Cloudflare refuses request bodies over 100 MB; keep a margin. */
export const MAX_FOLDER_UPLOAD = 95 * 1024 * 1024;

/** File types people may add: audio, and zip packs of audio (the archives folder holds those). */
export const FOLDER_UPLOAD_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  wav: "audio/wav",
  flac: "audio/flac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  aif: "audio/aiff",
  aiff: "audio/aiff",
  zip: "application/zip",
};

/** A safe Drive file name, and the content type that goes with its extension. Throws 415 for other files. */
export function folderUploadName(raw: string): { name: string; contentType: string } {
  const name = raw
    // eslint-disable-next-line no-control-regex -- control characters are exactly what is removed
    .replace(/[\\/\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  const contentType = FOLDER_UPLOAD_TYPES[ext];
  if (!name || name.startsWith(".") || !contentType)
    throw fail(415, `Only audio files (${Object.keys(FOLDER_UPLOAD_TYPES).join(", ")}) can go in the audio folder.`);
  return { name, contentType };
}
