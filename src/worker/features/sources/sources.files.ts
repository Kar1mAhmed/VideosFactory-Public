// The HTTP answers of package files: one file of a source or a component, and a whole version
// as a zip. Kept apart from the service because they build Responses; the headers are part of
// the API (text is never served as a page, files are immutable under their hash).
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { fetchKey } from "./library.service";
import { type SourceFile, fileType } from "./sources.rules";
import { findFile, loadSource } from "./sources.service";
import { zipSource } from "./zip.files";

const NOT_KEPT = (file: SourceFile) =>
  fail(
    404,
    `${file.path} is a media file that was in no library when the package was saved, so only its name and hash are kept. SOURCE.md says where it comes from.`,
  );

const LINK_ONLY = (file: SourceFile) =>
  fail(
    404,
    `${file.path} is library image \`${file.origin.slice("image:".length)}\`, which keeps a link, not a file. Get it with get_images; if its link has died, find the same picture or a similar one with its search terms.`,
  );

/** One file of a package, from R2 or Drive. */
export async function serveSourceFile(env: Env, file: SourceFile, download: boolean): Promise<Response> {
  if (!file.key) throw file.origin.startsWith("image:") ? LINK_ONLY(file) : NOT_KEPT(file);
  const obj = await fetchKey(env, file.key);
  if (!obj) throw fail(404, `The file ${file.path} is missing from storage.`);
  const type = fileType(file.path);
  return new Response(obj.body, {
    headers: {
      // Text is always sent as plain text so a stored HTML or SVG file can never run in the dashboard's origin.
      "content-type": type.startsWith("text/") || type === "application/json" ? "text/plain; charset=utf-8" : type,
      ...(obj.size === null ? {} : { "content-length": String(obj.size) }),
      "cache-control": "private, max-age=31536000, immutable",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
      "content-disposition": `${download ? "attachment" : "inline"}; filename="${(file.path.split("/").pop() ?? "file").replace(/[^\w.-]+/g, "-")}"`,
    },
  });
}

/** One file of a version of a source, found by its path or name. */
export async function serveSourceFileAt(env: Env, ref: string, version: unknown, path: string, download: boolean): Promise<Response> {
  const loaded = await loadSource(env, ref, version);
  return serveSourceFile(env, findFile(loaded, path), download);
}

/** A version as a zip download named <source id>-v<version>.zip. */
export async function serveSourceZip(env: Env, ref: string, version: unknown): Promise<Response> {
  const loaded = await loadSource(env, ref, version);
  const zip = await zipSource(env, loaded);
  return new Response(zip, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${loaded.source.id}-v${loaded.version.version}.zip"` },
  });
}
