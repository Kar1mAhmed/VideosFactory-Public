// Image files in R2, under images/<sha256>.<ext>. The library itself stores no new file: what is
// here is the store idea pictures use (storeImage), and serving a library image's copy that was
// stored before the library stopped storing files. Uploading the same file twice is harmless.
import type { StoredImage } from "../../../../shared/contracts/images";
import { sha256Hex } from "../../platform/crypto";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { pictureHeaders, serveWhole } from "../../platform/storage";
import type { ImageRow } from "./images.repo";
import { checkUpload } from "./images.rules";

/** The name a downloaded file gets: the slug and the file's extension. */
export const imageFileName = (row: Pick<ImageRow, "slug" | "file_key" | "file_url">) => {
  const ext = (row.file_key ?? row.file_url.split(/[?#]/)[0]).match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() ?? "jpg";
  return `${row.slug}.${ext}`;
};

/** Put an idea picture's bytes in R2 under their hash. */
export async function storeImage(env: Env, bytes: ArrayBuffer, contentType: string): Promise<StoredImage> {
  const { ext, storedType } = checkUpload(contentType, bytes.byteLength);
  const key = `images/${await sha256Hex(bytes)}.${ext}`;
  if (!(await env.ASSETS_BUCKET.head(key))) await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType: storedType } });
  return { key, contentType: storedType, size: bytes.byteLength };
}

/** The copy of a library image stored before the library kept links only. */
export async function serveStoredCopy(env: Env, row: ImageRow): Promise<Response> {
  if (!row.file_key) throw fail(404, "This image has no stored copy. Get it from its file_url, or find a similar one with its search terms.");
  const picture = { contentType: row.content_type ?? "image/jpeg", fileName: imageFileName(row), download: true };
  return serveWhole(env, row.file_key, "The stored copy of this image is missing.", (obj) => pictureHeaders(obj, picture));
}
