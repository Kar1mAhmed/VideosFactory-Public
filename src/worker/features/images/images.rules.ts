// Pure rules of the image library: how each field of a body is read, and what an idea picture may
// be (the one kind of image still stored). No database and no storage, so each refusal is
// unit-tested (images.rules.test.ts).
import { IMAGE_KINDS, IMAGE_MAX_SIDE, IMAGE_RIGHTS, MAX_IMAGE, type ImageKind, type ImageRights } from "../../../../shared/contracts/images";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import type { ImageFields, ImageRow } from "./images.repo";

/** Types an idea picture may be, with the extension each is kept under. */
const LIBRARY_IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};
// Idea pictures are optimised before they are stored: longest side at most IMAGE_MAX_SIDE, and a
// file no larger than MAX_IMAGE. Both live in shared/contracts/images.ts, which the dashboard's
// src/web/features/ideas/picture-file.ts reads too. The limit here is the backstop.
export const SCALE = `scale='min(${IMAGE_MAX_SIDE},iw)':'min(${IMAGE_MAX_SIDE},ih)':force_original_aspect_ratio=decrease`;

/** The type of an upload, its extension, and the type it is stored as; or the refusal for it. */
export function checkUpload(contentType: string, byteLength: number): { type: string; ext: string; storedType: string } {
  const type = contentType.split(";")[0].trim().toLowerCase();
  const ext = LIBRARY_IMAGE_TYPES[type];
  if (!ext) throw fail(415, "Upload a JPG, PNG, WebP or SVG image.");
  if (!byteLength) throw fail(400, "That file is empty.");
  if (byteLength > MAX_IMAGE)
    throw fail(
      413,
      `That image is ${(byteLength / 1048576).toFixed(1)} MB; the limit is 3 MB. Resize it so its longest side is at most 2560 px and save it as a JPG at about 85 quality (WebP if it has transparency), then upload it again. With ffmpeg: ffmpeg -y -i in.jpg -vf "${SCALE}" -q:v 3 -map_metadata -1 out.jpg`,
    );
  return { type, ext, storedType: type === "image/jpg" ? "image/jpeg" : type };
}

export const kindOf = (v: unknown): ImageKind => {
  if ((IMAGE_KINDS as readonly unknown[]).includes(v)) return v as ImageKind;
  throw fail(
    400,
    'Say what it is: "photo" for a real image of a real thing, "logo" for the logo of a company or brand, or "texture" for a surface used to blend images into a style.',
  );
};
/** A kind if it is one, else nothing (a search filter). */
export const kindOrNothing = (v: unknown): ImageKind | undefined => ((IMAGE_KINDS as readonly unknown[]).includes(v) ? (v as ImageKind) : undefined);
export const rightsOf = (v: unknown): ImageRights => ((IMAGE_RIGHTS as readonly string[]).includes(v as string) ? (v as ImageRights) : "unclear");
/** Rights if they are valid, else nothing (a search filter). */
export const rightsOrNothing = (v: unknown): ImageRights | undefined =>
  (IMAGE_RIGHTS as readonly string[]).includes(v as string) ? (v as ImageRights) : undefined;
export const tagsOf = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map((t) => text(t, 30).toLowerCase()).filter(Boolean))].slice(0, 12) : []);
/** An http(s) link, or "" when the value is not one. */
export const linkOf = (v: unknown): string => {
  const url = text(v, 600);
  return /^https?:\/\/\S+$/i.test(url) ? url : "";
};
/** The words that find an image again: free text, one search or several separated by ";". */
export const searchTermsOf = (v: unknown): string => text(v, 300);

export const intOrNull = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? Math.round(n) : null;
};
/** A pixel size sent with an upload, or null to keep the recorded one. */
export const dimensionOrNull = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n) : null);

function nameOf(v: unknown): string {
  const name = text(v, 80);
  if (!name) throw fail(400, "Give the image a name.");
  return name;
}

/**
 * The fields of a new image, read from a body. The library keeps no file, so a new image must say
 * where to get it (the file's link and the page that states the licence) and how to find it again.
 */
export function newImageFields(input: Record<string, unknown>): ImageFields {
  const fields = readNewFields(input);
  if (!fields.file_url) throw fail(400, "Give file_url: the direct link to the image file (https://…), the one you downloaded.");
  if (!fields.source_url) throw fail(400, "Give source_url: the page the image came from, the one that states its licence (https://…).");
  if (!fields.search_terms)
    throw fail(
      400,
      'Give search_terms: the words you searched with to find it, so a later session can find it again if the link dies, e.g. "Antilia Mumbai tower".',
    );
  return fields;
}

const readNewFields = (input: Record<string, unknown>): ImageFields => ({
  kind: kindOf(input.kind),
  name: nameOf(input.name),
  subject: text(input.subject, 120),
  description: text(input.description, 600),
  tags_json: JSON.stringify(tagsOf(input.tags)),
  file_url: linkOf(input.fileUrl),
  search_terms: searchTermsOf(input.searchTerms),
  width: intOrNull(input.width, 1, 40_000),
  height: intOrNull(input.height, 1, 40_000),
  source: text(input.source, 80),
  source_url: linkOf(input.sourceUrl),
  author: text(input.author, 120),
  license: text(input.license, 120),
  credit: text(input.credit, 200),
  rights: rightsOf(input.rights),
  notes: text(input.notes, 1000),
});

/** The fields after an edit: what the body sends replaces, what it leaves out is kept. */
export function editedImageFields(row: ImageRow, input: Record<string, unknown>): ImageFields {
  const has = (k: string) => input[k] !== undefined;
  const name = has("name") ? text(input.name, 80) : row.name;
  if (!name) throw fail(400, "Give the image a name.");
  return {
    kind: has("kind") ? kindOf(input.kind) : row.kind,
    name,
    subject: has("subject") ? text(input.subject, 120) : row.subject,
    description: has("description") ? text(input.description, 600) : row.description,
    tags_json: has("tags") ? JSON.stringify(tagsOf(input.tags)) : row.tags_json,
    file_url: has("fileUrl") ? linkOf(input.fileUrl) : row.file_url,
    search_terms: has("searchTerms") ? searchTermsOf(input.searchTerms) : row.search_terms,
    width: has("width") ? intOrNull(input.width, 1, 40_000) : row.width,
    height: has("height") ? intOrNull(input.height, 1, 40_000) : row.height,
    source: has("source") ? text(input.source, 80) : row.source,
    source_url: has("sourceUrl") ? linkOf(input.sourceUrl) : row.source_url,
    author: has("author") ? text(input.author, 120) : row.author,
    license: has("license") ? text(input.license, 120) : row.license,
    credit: has("credit") ? text(input.credit, 200) : row.credit,
    rights: has("rights") ? rightsOf(input.rights) : row.rights,
    notes: has("notes") ? text(input.notes, 1000) : row.notes,
  };
}
