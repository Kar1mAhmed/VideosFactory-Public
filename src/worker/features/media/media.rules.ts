// Pure rules of voiceovers and videos: accepted upload types and sizes, how each field of a body
// is read, and the caption checks a video passes before review. Unit-tested in media.rules.test.ts.
import { CAPTION_RULE, captionProblems, missingCaptions, normalizeCaptions } from "../../../../shared/domain/captions";
import { VIDEO_STATUSES, type VideoStatus } from "../../../../shared/contracts/media";
import { PLATFORMS, PLATFORM_LABELS, type Platform } from "../../../../shared/domain/platforms";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";

export type UploadFolder = "voiceovers" | "videos" | "posters" | "previews";

const AUDIO: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/aac": "aac",
  "audio/flac": "flac",
};
const VIDEO: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };
const IMAGE: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const UPLOAD_LIMITS: Record<UploadFolder, number> = {
  voiceovers: 40 * 1024 * 1024,
  videos: 95 * 1024 * 1024,
  posters: 5 * 1024 * 1024,
  previews: 12 * 1024 * 1024,
};
/** Bodies over this are streamed to R2 instead of read into memory. */
export const STREAM_ABOVE = 20 * 1024 * 1024;
const MAX_DIRECT = 2 * 1024 * 1024 * 1024; // 2 GB; one R2 PUT allows up to 5 GB

/** Where a direct upload of a video lands. Fixed per video so the complete step can find it. */
/** What to tell someone who asks for a video's file after it was removed from storage. */
export function removedFileMessage(v: { file_removed_at: string | null; file_removed_reason: string | null }): string {
  const day = (v.file_removed_at ?? "").slice(0, 10);
  return v.file_removed_reason === "auto-cleanup"
    ? `The file of this video was removed from storage on ${day}, after the video was posted on every platform. The published links are on the video. To post it again, upload a new render with replace_video_file.`
    : `The file of this video was removed from storage on ${day} to save space. Render it again from its source and upload it with replace_video_file.`;
}

export const directVideoKey = (id: string) => `videos/${id}-direct.mp4`;

/**
 * Where a direct upload that replaces the video's file lands: the one of the video's two direct
 * keys that is not its current file, so the current file keeps playing (and posting) until the
 * new one is confirmed. The confirm step works it out again from the same current key.
 */
export const replacementVideoKey = (id: string, currentKey: string | null) =>
  currentKey === directVideoKey(id) ? `videos/${id}-direct-b.mp4` : directVideoKey(id);

/**
 * Why a video's file may not be replaced, or null when it may. A post on a platform cannot be
 * changed from here, so a video that is published or posted anywhere keeps its file (make a new
 * video instead), and so does one whose upload to a platform is running. Queued and scheduled
 * publications do not block it: the publisher reads the file when it posts. A video whose file
 * was removed (`fileRemoved`) may get a new one: it only needs the file back.
 */
export function replaceRefusal(v: { status: string; livePosts: number; postingNow: number; fileRemoved?: boolean }): string | null {
  // A video whose file was removed after it was posted may get a file again (to post it somewhere new); the posts stay as they are.
  if (!v.fileRemoved && (v.status === "published" || v.livePosts > 0))
    return "This video is already posted on a platform, and a post cannot be changed from here. Register the fixed render as a new video with add_video instead.";
  if (v.postingNow > 0) return "A publication of this video is uploading to a platform right now. Replace the file after it finishes.";
  return null;
}

/** The content type and extension of an upload into `folder`, or the refusal; also refuses a declared size over the limit. */
export function checkUploadHeaders(
  folder: UploadFolder,
  contentType: string | null,
  contentLength: string | null,
): { type: string; ext: string; declared: number } {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  const types = folder === "voiceovers" ? AUDIO : folder === "posters" ? IMAGE : VIDEO;
  const ext = types[type];
  if (!ext) throw fail(415, `Send the file with a Content-Type header. Accepted here: ${[...new Set(Object.values(types))].join(", ")}.`);
  const declared = Number(contentLength);
  if (Number.isFinite(declared) && declared > UPLOAD_LIMITS[folder]) throw fail(413, tooBig(folder));
  return { type, ext, declared };
}

export const tooBig = (folder: UploadFolder) => `That file is over ${Math.round(UPLOAD_LIMITS[folder] / 1024 / 1024)} MB.`;

/** A direct upload's object passes when it is an MP4 of 1 byte to 2 GB; otherwise the refusal to give. */
export function directUploadProblem(contentType: string | undefined, size: number): string | null {
  const type = (contentType ?? "").split(";")[0].trim().toLowerCase();
  if (type !== "video/mp4" || size === 0 || size > MAX_DIRECT)
    return `The upload was rejected (${type || "no content type"}, ${size} bytes): send an MP4 up to 2 GB with Content-Type: video/mp4.`;
  return null;
}

/** A whole number in [min, max] (numbers or numeric text), else null. */
export const num = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null;
};

/** A long text (a script): trimmed and capped, "" when it is not text. */
export const longText = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 20000) : "");

export const statusOf = (v: unknown, fallback: VideoStatus): VideoStatus =>
  (VIDEO_STATUSES as readonly unknown[]).includes(v) ? (v as VideoStatus) : fallback;

/** A status filter: a valid status, else no filter. */
export const statusFilter = (v: unknown): VideoStatus | undefined => (v && (VIDEO_STATUSES as readonly unknown[]).includes(v) ? (v as VideoStatus) : undefined);

// Captions from Claude or a person: tidied, and refused when a platform's limit is broken,
// so the problem is fixed before a post fails on it.
export function captionsOf(v: unknown): string {
  const captions = normalizeCaptions(v);
  const errors = Object.entries(captions).flatMap(([p, c]) =>
    c ? captionProblems(p as Platform, c).errors.map((e) => `${PLATFORM_LABELS[p as Platform]}: ${e}`) : [],
  );
  if (errors.length) throw fail(400, `Fix the captions: ${errors.join(" ")}`);
  return JSON.stringify(captions);
}

/** A list of library slugs (sounds or images): trimmed, without repeats, at most 80. */
export const slugListOf = (v: unknown) => JSON.stringify(Array.isArray(v) ? [...new Set(v.map((s) => text(s, 100)).filter(Boolean))].slice(0, 80) : []);

// A video goes to review only with a caption for each platform it will be posted to:
// the platforms the project has an account on, or all four while it has none yet.
export function checkCaptionsForReview(accountPlatforms: Platform[], captions: unknown): void {
  const platforms = accountPlatforms.length ? accountPlatforms : PLATFORMS;
  const missing = missingCaptions(normalizeCaptions(captions), platforms);
  if (missing.length)
    throw fail(
      400,
      `A video goes to review only with its captions written. Missing: ${missing.map((p) => PLATFORM_LABELS[p]).join(", ")}. Pass \`captions\` (read the skill \`platform-captions\` first). ${CAPTION_RULE}`,
    );
}

export const NO_SOURCE =
  "A video goes to review only with its source saved, because the MP4 may be removed later and the source is what remains. Call save_video_source, run its command, then pass the source id as `source`. (A work in progress can be registered with status draft without one.)";
