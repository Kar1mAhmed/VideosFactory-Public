// Where a package's files are: which blobs storage already has, which media files are the
// same as a library sound or image (a package points at those, never copies them), and reading
// a file back from R2 or, for a library sound kept in Google Drive, from Drive.
import { driveFile, driveMd5 } from "../../integrations/gdrive";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { findImageFilesByHash, findImagesBySlug } from "../images";
import { driveCredential } from "../settings";
import { findSoundFilesByHash, findSoundFilesBySize } from "../sounds";
import { listStoredBlobHashes, updateVersionFiles, type VersionRow } from "./sources.repo";
import { type SourceFile, hexOf, mediaKind } from "./sources.rules";

/** The hashes in `hashes` whose blob is already stored, asked 80 at a time. */
export async function storedBlobs(env: Env, hashes: string[]): Promise<Set<string>> {
  const have = new Set<string>();
  for (let i = 0; i < hashes.length; i += 80) {
    for (const b of await listStoredBlobHashes(env.DB, hashes.slice(i, i + 80))) have.add(b.sha256);
  }
  return have;
}

/**
 * Find library files with the same content. A library image, and a sound added through the
 * dashboard, has its SHA-256 in its R2 key. A sound kept in Google Drive does not (`drive/<id>.mp3`),
 * so audio is also matched by size, then confirmed by the MD5 that Drive (or R2) keeps for the file.
 */
const driveId = (key: string) => key.slice("drive/".length).replace(/\.[a-z0-9]+$/, "");

interface StoredFile {
  body: ReadableStream | null;
  size: number | null;
  bytes: () => Promise<ArrayBuffer>;
}

/** Read a file by its key: an R2 object, or for a library sound kept in Google Drive, the Drive file. */
export async function fetchKey(env: Env, key: string): Promise<StoredFile | null> {
  if (key.startsWith("drive/")) {
    const res = await driveFile(await driveCredential(env), driveId(key), null);
    const len = Number(res.headers.get("content-length"));
    return { body: res.body, size: Number.isFinite(len) && len > 0 ? len : null, bytes: () => res.arrayBuffer() };
  }
  const obj = await env.ASSETS_BUCKET.get(key);
  return obj ? { body: obj.body, size: obj.size, bytes: () => obj.arrayBuffer() } : null;
}

type Wanted = { path: string; sha256: string; size: number; md5?: string; image?: string };

export async function matchLibrary(env: Env, items: Wanted[]): Promise<Map<string, { key: string; origin: string }>> {
  const found = new Map<string, { key: string; origin: string }>();
  if (!items.length) return found;
  for (const [find, prefix, label] of [
    [findSoundFilesByHash, "audio", "sound"],
    [findImageFilesByHash, "images", "image"],
  ] as const) {
    for (let i = 0; i < items.length; i += 40) {
      const part = items.slice(i, i + 40);
      const results = await find(
        env,
        part.map((f) => f.sha256),
      );
      for (const r of results) found.set(r.file_key.slice(prefix.length + 1, prefix.length + 65), { key: r.file_key, origin: `${label}:${r.slug}` });
    }
  }
  await matchAudioByMd5(env, items, found);
  await matchImagesBySlug(env, items, found);
  return found;
}

/**
 * Pictures the manifest names by library slug. The library keeps a link, not a file, so the pointer
 * has no key unless the image has a copy stored from before; get_images gets the picture. Adds to `found`.
 */
async function matchImagesBySlug(env: Env, items: Wanted[], found: Map<string, { key: string; origin: string }>): Promise<void> {
  const named = items.filter((f) => f.image && !found.has(f.sha256));
  if (!named.length) return;
  const rows = new Map((await findImagesBySlug(env, [...new Set(named.map((f) => f.image as string))].slice(0, 90))).map((r) => [r.slug, r]));
  for (const f of named) {
    const row = rows.get(f.image as string);
    if (row) found.set(f.sha256, { key: row.file_key ?? "", origin: `image:${row.slug}` });
  }
}

/** Audio not matched by hash: same size in the sound library, confirmed by MD5. Adds to `found`. */
async function matchAudioByMd5(env: Env, items: Wanted[], found: Map<string, { key: string; origin: string }>): Promise<void> {
  const audio = items.filter((f) => f.md5 && !found.has(f.sha256) && mediaKind(f.path) === "audio");
  // Each Drive check is an outside request, and a Worker may make only so many in one call.
  // What is left over is matched the next time the package is read.
  let driveChecks = 0;
  for (let i = 0; i < audio.length; i += 40) {
    const part = audio.slice(i, i + 40);
    const results = await findSoundFilesBySize(
      env,
      part.map((f) => f.size),
    );
    for (const r of results) {
      const same = part.filter((f) => f.size === r.size && !found.has(f.sha256));
      if (!same.length) continue;
      if (r.file_key.startsWith("drive/") && ++driveChecks > 30) continue;
      const md5 = r.file_key.startsWith("drive/")
        ? await driveMd5(await driveCredential(env).catch(() => null), driveId(r.file_key))
        : hexOf((await env.ASSETS_BUCKET.head(r.file_key))?.checksums?.md5);
      for (const f of same) if (md5 && md5 === f.md5) found.set(f.sha256, { key: r.file_key, origin: `sound:${r.slug}` });
    }
  }
}

/**
 * A package is re-pointed whenever it is read. A media file that was in no library when the
 * package was saved may have been added since, and a package saved before media became pointers
 * holds stored copies that a library also has. Each match is written back, so it is found once.
 */
export async function resolveLate(env: Env, row: VersionRow, files: SourceFile[]): Promise<SourceFile[]> {
  const open = files.filter((f) => mediaKind(f.path) && (f.origin === "unlinked" || f.origin === "blob"));
  if (!open.length) return files;
  // A stored copy from before pointers has no MD5 on record; R2 has it.
  const md5s = new Map<string, string>();
  for (const f of open)
    if (!f.md5 && f.origin === "blob" && mediaKind(f.path) === "audio") md5s.set(f.sha256, hexOf((await env.ASSETS_BUCKET.head(f.key))?.checksums?.md5));
  const found = await matchLibrary(
    env,
    open.map((f) => ({ path: f.path, sha256: f.sha256, size: f.size, md5: f.md5 || md5s.get(f.sha256) })),
  );
  let changed = false;
  const next = files.map((f) => {
    if (!open.includes(f)) return f;
    const md5 = f.md5 || md5s.get(f.sha256);
    const hit = found.get(f.sha256);
    if (!hit && (!md5 || md5 === f.md5)) return f;
    changed = true;
    return { ...f, ...(md5 ? { md5 } : {}), ...(hit ?? {}) };
  });
  if (changed) await updateVersionFiles(env.DB, row.source_id, row.version, JSON.stringify(next));
  return next;
}

/** The text of a stored code or text file. The caller has checked that it is one. */
export async function readStoredText(env: Env, file: SourceFile): Promise<string> {
  const obj = await env.ASSETS_BUCKET.get(file.key);
  if (!obj) throw fail(404, `The file ${file.path} is missing from storage.`);
  return obj.text();
}
