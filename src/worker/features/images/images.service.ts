// The image library: real photographs of the things videos talk about, the logos of the companies
// and brands they mention, and the textures styles use to blend them in. The library stores no
// files: each row records where to get the picture (file_url, and source_url, the page that states
// the licence) and the words that found it (search_terms), so a session can download it again or,
// when the link has died, find the same picture or a similar one. Copies stored in R2 before this
// (file_key) stay as a fallback.
import type { ImageKind } from "../../../../shared/contracts/images";
import { randomToken } from "../../platform/crypto";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import { logActivity } from "../activity";
import {
  type ImageRow,
  findImageByIdOrSlug,
  imageSlugTaken,
  incrementImageUses,
  insertImage,
  listActiveImages,
  listImageFilesByHash,
  listImagesBySlug,
  updateImageDetails,
} from "./images.repo";
import { editedImageFields, newImageFields } from "./images.rules";

// The whole library is read and filtered here: a few hundred to a few thousand rows. Past that,
// filter in SQL instead (an index on kind, and paging).
export async function listImages(env: Env, filter: { kind?: ImageKind } = {}): Promise<ImageRow[]> {
  return (await listActiveImages(env.DB)).filter((r) => !filter.kind || r.kind === filter.kind);
}

export async function getImageRow(env: Env, idOrSlug: string): Promise<ImageRow> {
  const row = await findImageByIdOrSlug(env.DB, idOrSlug);
  if (!row) throw fail(404, `No image called "${idOrSlug}" in the library.`);
  return row;
}

async function freeSlug(env: Env, name: string): Promise<string> {
  const base = slugify(name, "image");
  for (let n = 1; n < 200; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await imageSlugTaken(env.DB, slug))) return slug;
  }
  return `${base}-${randomToken(4).toLowerCase()}`;
}

/** add_image: record a picture found outside, by its links and search terms. Logged. */
export async function addImage(env: Env, input: Record<string, unknown>, actor: Actor): Promise<ImageRow> {
  const fields = newImageFields(input);
  const id = newId("img");
  await insertImage(env.DB, { ...fields, id, slug: await freeSlug(env, fields.name), created_by: actor.id, created_at: now() });
  const row = await getImageRow(env, id);
  await logActivity(env, actor, { action: "created", entityType: "image", entityId: row.id, summary: `Added ${row.kind} ${row.name} to the image library` });
  return row;
}

/** update_image: change the details given. Logged. `changes` uses the contract's field names (fileUrl, sourceUrl…). */
export async function reviseImage(env: Env, revision: { image: string; changes: Record<string, unknown> }, actor: Actor): Promise<ImageRow> {
  const row = await getImageRow(env, revision.image);
  if (!Object.keys(revision.changes).length) throw fail(400, "Pass at least one field to change.");
  await updateImageDetails(env.DB, row.id, editedImageFields(row, revision.changes), now());
  const saved = await getImageRow(env, row.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "image",
    entityId: saved.id,
    summary: `Updated the details of ${saved.name} in the image library`,
  });
  return saved;
}

/** get_images counts each image it hands out as a use. */
export const markImagesUsed = async (env: Env, ids: string[]): Promise<void> => {
  if (ids.length) await incrementImageUses(env.DB, ids, now());
};

/** Live images whose stored copy (images/<sha256>.<ext>) has one of these SHA-256 hashes. */
export const findImageFilesByHash = (env: Env, hashes: string[]): Promise<{ slug: string; file_key: string }[]> => listImageFilesByHash(env.DB, hashes);

/** Live images with these slugs, with the key of the stored copy when there is one. */
export const findImagesBySlug = (env: Env, slugs: string[]): Promise<{ slug: string; file_key: string | null }[]> =>
  slugs.length ? listImagesBySlug(env.DB, slugs) : Promise.resolve([]);
