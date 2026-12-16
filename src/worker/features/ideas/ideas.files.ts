// The pictures of ideas in R2: one served as a file (sandboxed, so an SVG cannot run anything)
// and the bytes of one read back for a tool reply.
import type { Env } from "../../platform/env";
import { pictureHeaders, serveWhole } from "../../platform/storage";
import { getIdeaImageRow } from "./pictures.service";

/** One picture as a file response. */
export async function serveIdeaImage(env: Env, imageId: string, download = false): Promise<Response> {
  const r = await getIdeaImageRow(env, imageId);
  const picture = { contentType: r.content_type, fileName: `${r.id}.${r.file_key.split(".").pop()}`, download };
  return serveWhole(env, r.file_key, "The file for this picture is missing from storage.", (obj) => pictureHeaders(obj, picture));
}

/** The bytes of a stored picture, or null when the file is missing from storage. */
export async function readIdeaPicture(env: Env, key: string): Promise<ArrayBuffer | null> {
  const file = await env.ASSETS_BUCKET.get(key);
  return file ? file.arrayBuffer() : null;
}
