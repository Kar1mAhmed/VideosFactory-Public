// Pure rules of a project's branding files: the upload id a signed link carries, the kind a
// file is filed under, and the pending slots a new upload leaves.
import { BRAND_FILE_KINDS, type BrandFile, type BrandFileKind } from "../../../../shared/domain/branding";
import { fail } from "../../platform/errors";

/** A Claude upload goes through a signed link that names project and file: `<projectId>~<fileId>`. */
export const brandUploadId = (projectId: string, fileId: string) => `${projectId}~${fileId}`;

export function parseBrandUploadId(id: string): { projectId: string; fileId: string } {
  const [projectId, fileId] = id.split("~");
  if (!projectId || !fileId) throw fail(404, "This link is not valid.");
  return { projectId, fileId };
}

/** The kind a file is filed under; anything unknown is "other". */
export const brandFileKind = (v: unknown): BrandFileKind => BRAND_FILE_KINDS.find((k) => k === v) ?? "other";

/** Branding files with the new pending slot, dropping slots older than a day that were never uploaded. */
export function withPendingSlot(files: BrandFile[], file: BrandFile, nowMs: number): BrandFile[] {
  const day = nowMs - 24 * 3600 * 1000;
  return [...files.filter((f) => f.key || Date.parse(f.addedAt) > day), file];
}
