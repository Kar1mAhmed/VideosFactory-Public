// The profile photos in R2, under avatars/<user id>/<sha256>.<ext>: storing an upload, removing a
// replaced one and serving it. Each photo belongs to one person, so a replaced one is deleted.
import { sha256Hex } from "../../platform/crypto";
import type { Env } from "../../platform/env";
import { pictureHeaders, serveWhole } from "../../platform/storage";

/** Stores a person's photo and returns its key. */
export async function putAvatarFile(env: Env, userId: string, bytes: ArrayBuffer, file: { contentType: string; ext: string }): Promise<string> {
  const key = `avatars/${userId}/${await sha256Hex(bytes)}.${file.ext}`;
  await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType: file.contentType } });
  return key;
}

/** Removes a photo that is no longer anyone's. */
export const deleteAvatarFile = (env: Env, key: string): Promise<void> => env.ASSETS_BUCKET.delete(key);

/** A stored photo as a response, sandboxed like every uploaded picture. */
export const serveAvatarFile = (env: Env, key: string): Promise<Response> =>
  serveWhole(env, key, "That photo is missing from storage.", (obj) =>
    pictureHeaders(obj, {
      contentType: obj.httpMetadata?.contentType ?? "application/octet-stream",
      fileName: key.split("/").pop() ?? "photo",
      download: false,
    }),
  );
