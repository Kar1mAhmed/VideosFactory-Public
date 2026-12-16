// What the image library sends and receives. The library stores no files: each image is a record of
// where to get it (the file's link, the page that states the licence) and the words that find it
// again. Pure types and constants.

export const IMAGE_KINDS = ["photo", "logo", "texture"] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];

/** How sure the rights are; "unclear" needs a person's OK before a published video uses it. */
export const IMAGE_RIGHTS = ["free", "press", "trademark", "own", "unclear"] as const;
export type ImageRights = (typeof IMAGE_RIGHTS)[number];

// Idea pictures (screenshots) are still stored in R2 under images/<sha256>.<ext>, optimised first: the
// longest side at most IMAGE_MAX_SIDE and the file at most MAX_IMAGE bytes. The dashboard shrinks
// them in the browser (src/web/features/ideas/picture-file.ts) and the Worker refuses anything
// larger (src/worker/features/images/images.rules.ts): one home for both.
export const MAX_IMAGE = 3 * 1024 * 1024;
export const IMAGE_MAX_SIDE = 2560;

export interface ImageView {
  id: string;
  slug: string;
  kind: ImageKind;
  name: string;
  subject: string;
  description: string;
  tags: string[];
  /** The direct link to the file; empty when nobody recorded one. */
  fileUrl: string;
  /** The words that found it, to find it (or a similar one) again. */
  searchTerms: string;
  /** A copy stored in R2 before the library stopped storing files. */
  hasStoredCopy: boolean;
  width: number | null;
  height: number | null;
  source: string;
  sourceUrl: string;
  author: string;
  license: string;
  credit: string;
  rights: ImageRights;
  notes: string;
  useCount: number;
  lastUsedAt: string | null;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** POST /api/images/upload: an idea picture stored under its hash, to attach by `key`. */
export interface StoredImage {
  key: string;
  contentType: string;
  size: number;
}
