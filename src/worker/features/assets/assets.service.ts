// The rules of assets: which images may be uploaded and how large, storing them under the hash
// of their content, and recording a stored file (other features' uploads are recorded here too).
import { MAX_ASSET_BYTES } from "../../../../shared/contracts/assets";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { putContentAddressed } from "../../platform/storage";
import { now } from "../../platform/time";
import { insertAsset } from "./assets.repo";
import { assetExtension } from "./assets.rules";

/** Records a file stored in R2 under its content hash (once per key), as dashboard uploads are. */
export async function recordAsset(env: Env, a: { key: string; contentType: string; size: number; name: string; uploadedBy: string | null }): Promise<void> {
  await insertAsset(env.DB, { key: a.key, contentType: a.contentType, size: a.size, originalName: a.name, uploadedBy: a.uploadedBy, at: now() });
}

/**
 * Stores an uploaded image (at most 5 MB) by content hash and records it. The type is checked
 * before the body is read (`bytes` is called only then), so an unsupported file is refused unread.
 */
export async function storeAsset(
  env: Env,
  file: { contentType: string; bytes: () => Promise<ArrayBuffer>; name: string },
  actor: Actor,
): Promise<{ key: string; contentType: string; size: number }> {
  const ext = assetExtension(file.contentType);
  const bytes = await file.bytes();
  if (!bytes.byteLength) throw fail(400, "That file is empty.");
  if (bytes.byteLength > MAX_ASSET_BYTES) throw fail(413, "That image is over 5 MB. Export a smaller one.");
  const key = await putContentAddressed(env, bytes, file.contentType, ext);
  await recordAsset(env, { key, contentType: file.contentType, size: bytes.byteLength, name: file.name, uploadedBy: actor.id });
  return { key, contentType: file.contentType, size: bytes.byteLength };
}
