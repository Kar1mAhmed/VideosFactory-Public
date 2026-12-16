// Pure rules about the files of a package (a video source or a component): where a blob is
// kept, which paths are usable, what type a file is, whether it is media a package only points
// at, and how a file is found by a path or a name. No storage, no SQL.
import { fail } from "../../platform/errors";

export const SHA = /^[a-f0-9]{64}$/;
export const blobKey = (sha: string) => `sources/blobs/${sha}`;

export interface SourceFile {
  path: string;
  sha256: string;
  size: number;
  /** MD5 of a media file, kept so a library whose keys are not hashes can still be matched. */
  md5?: string;
  /**
   * Where the bytes are in R2. Empty for a media file that is in no library (only its path and hash
   * are recorded) and for a library image, which keeps a link instead of a file (get_images gives it).
   */
  key: string;
  /**
   * "blob" for code and text, which the package stores. Media is never stored in a
   * package: "sound:<slug>", "image:<slug>" and "voiceover:<id>" point at the file
   * in its library, and "unlinked" is a media file found in none of them, recorded by name and hash only.
   */
  origin: string;
}

export function cleanPath(v: unknown): string {
  const p = typeof v === "string" ? v.replace(/\\/g, "/").trim() : "";
  // eslint-disable-next-line no-control-regex -- control characters are exactly what is refused
  if (!p || p.length > 300 || p.startsWith("/") || /[\u0000-\u001f<>:"|?*]/.test(p)) throw fail(400, `Not a usable file path: ${JSON.stringify(v)}`);
  if (p.split("/").some((seg) => !seg || seg === "." || seg === "..")) throw fail(400, `Not a usable file path: ${p}`);
  return p;
}

/**
 * The library image a manifest says a media file is: save-source.mjs and save-component.mjs read it
 * from the images.json beside the pictures. A slug, or "" when there is none or the file is no image.
 */
export const imageSlugOf = (path: string, v: unknown): string => {
  const slug = typeof v === "string" ? v.trim().toLowerCase() : "";
  return mediaKind(path) === "image" && /^[a-z0-9][a-z0-9-]{0,99}$/.test(slug) ? slug : "";
};

/** An MD5 or other checksum from R2 as lowercase hex; "" when there is none. */
export const hexOf = (buf: ArrayBuffer | undefined) => (buf ? [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("") : "");

/** A version number from a query or arguments: a whole number from 1, else undefined (the current one). */
export const versionNumber = (v: unknown): number | undefined => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 1 ? n : undefined;
};

const TYPES: Record<string, string> = {
  ts: "text/plain",
  tsx: "text/plain",
  js: "text/plain",
  jsx: "text/plain",
  mjs: "text/plain",
  cjs: "text/plain",
  css: "text/plain",
  md: "text/plain",
  txt: "text/plain",
  json: "application/json",
  html: "text/plain",
  svg: "text/plain",
  yml: "text/plain",
  yaml: "text/plain",
  csv: "text/plain",
  srt: "text/plain",
  vtt: "text/plain",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  flac: "audio/flac",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  avif: "image/avif",
  bmp: "image/bmp",
  tif: "image/tiff",
  tiff: "image/tiff",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  woff: "font/woff",
  woff2: "font/woff2",
  ttf: "font/ttf",
  otf: "font/otf",
};
export const fileType = (path: string) => TYPES[path.split(".").pop()?.toLowerCase() ?? ""] ?? "application/octet-stream";
/** "audio", "image", "video" or "font" for a file a package may only point at; "" for code and text. */
export const mediaKind = (path: string) => {
  const kind = fileType(path).split("/")[0];
  return kind === "audio" || kind === "image" || kind === "video" || kind === "font" ? kind : "";
};
export const isTextFile = (path: string) => fileType(path).startsWith("text/") || fileType(path) === "application/json";

/** A file of a package by its full path, or by a bare name or path tail when only one file matches. `owner` names the package in the refusal. */
export function findPackageFile(files: SourceFile[], path: string, owner: "source" | "component"): SourceFile {
  const want = path.replace(/\\/g, "/").replace(/^\.?\//, "");
  const exact = files.find((f) => f.path === want);
  if (exact) return exact;
  const tails = files.filter((f) => f.path.endsWith(`/${want}`));
  if (tails.length === 1) return tails[0];
  if (tails.length > 1) throw fail(400, `"${want}" matches ${tails.length} files: ${tails.map((f) => f.path).join(", ")}. Pass the full path.`);
  throw fail(
    404,
    `The ${owner} has no file "${want}". Its files: ${files
      .map((f) => f.path)
      .join(", ")
      .slice(0, 1500)}`,
  );
}

/** How a session gets the file a pointer leads to, one at a time. The restore command gets them all. */
export function pointerHelp(origin: string): string {
  const [kind, id] = [origin.split(":")[0], origin.slice(origin.indexOf(":") + 1)];
  if (kind === "sound") return `library sound \`${id}\`: \`get_sounds\` with that slug`;
  if (kind === "image")
    return `library image \`${id}\`: \`get_images\` with that slug gives its link (if the link has died, a similar picture found with its search terms is fine)`;
  if (kind === "voiceover") return `voiceover \`${id}\`: \`get_voiceover\` with that id`;
  if (origin === "unlinked") return "no pointer: it was in no library. SOURCE.md says how it is made or where it came from";
  return "stored in this package";
}

/** Same path, hash and origin: a file that moved from a stored copy to a pointer is a change. */
export const fileMark = (f: SourceFile) => `${f.path}\n${f.sha256}\n${f.origin}`;
