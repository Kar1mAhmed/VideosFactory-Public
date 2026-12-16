// Serving a stored asset by its file name (<sha256>.<ext>). Keys are content hashes, so a file
// at a key never changes and is cached for a year.
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { serveWhole } from "../../platform/storage";

export async function serveAsset(env: Env, file: string): Promise<Response> {
  if (!/^[a-f0-9]{64}\.[a-z0-9]{2,5}$/.test(file)) throw fail(404, "No such file.");
  return serveWhole(env, `assets/${file}`, "No such file.", (obj) => ({
    "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream",
    "cache-control": "private, max-age=31536000, immutable",
    "x-content-type-options": "nosniff",
    // Uploaded SVGs must never run script, even when opened directly.
    "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
  }));
}
