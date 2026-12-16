// The pictures of an idea: attaching one (bytes from a signed upload, or the key of a picture
// already uploaded to the image store), serving one, and reading them for Claude.
import { MAX_IDEA_IMAGES } from "../../../../shared/contracts/ideas";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { storeImage } from "../images";
import { type IdeaImageRow, type IdeaRow, countIdeaImages, findActiveIdeaImage, insertIdeaImage, setIdeaCover } from "./ideas.repo";
import { dimension } from "./ideas.rules";

const UPLOADED_IMAGE_KEY = /^images\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/;

/** Where the picture's bytes are: stored now from `bytes`, or already in the image store under `key`. */
async function storedPicture(
  env: Env,
  file: { bytes: ArrayBuffer; contentType: string } | { key: string },
): Promise<{ key: string; contentType: string; size: number }> {
  if ("bytes" in file) return storeImage(env, file.bytes, file.contentType);
  if (!UPLOADED_IMAGE_KEY.test(file.key)) throw fail(400, "That is not an uploaded picture.");
  const head = await env.ASSETS_BUCKET.head(file.key);
  if (!head) throw fail(400, "That picture was not uploaded. Upload it again.");
  return { key: file.key, contentType: head.httpMetadata?.contentType ?? "image/jpeg", size: head.size };
}

/**
 * Attach a picture as the idea's last one. The first picture, or one marked `cover`, becomes
 * the cover; `row.cover_id` is updated in place so a caller adding several sees it.
 */
export async function addIdeaImage(
  env: Env,
  input: {
    idea: Pick<IdeaRow, "id" | "cover_id">;
    file: { bytes: ArrayBuffer; contentType: string } | { key: string };
    width?: unknown;
    height?: unknown;
    caption?: unknown;
    cover?: boolean;
  },
  actor: Actor,
): Promise<string> {
  const { idea: row, file, ...extra } = input;
  const count = await countIdeaImages(env.DB, row.id);
  if (count.n >= MAX_IDEA_IMAGES) throw fail(409, `An idea holds at most ${MAX_IDEA_IMAGES} pictures. Remove one first.`);
  const stored = await storedPicture(env, file);
  const id = newId("idi");
  await insertIdeaImage(env.DB, {
    id,
    ideaId: row.id,
    key: stored.key,
    contentType: stored.contentType,
    size: stored.size,
    width: dimension(extra.width),
    height: dimension(extra.height),
    caption: text(extra.caption, 200),
    position: count.last + 1,
    createdBy: actor.id,
    at: now(),
  });
  if (!row.cover_id || extra.cover) await setIdeaCover(env.DB, row.id, id, now());
  row.cover_id = row.cover_id && !extra.cover ? row.cover_id : id;
  return id;
}

export async function getIdeaImageRow(env: Env, imageId: string): Promise<IdeaImageRow> {
  const r = await findActiveIdeaImage(env.DB, imageId);
  if (!r) throw fail(404, "No such picture.");
  return r;
}
