// Storing a project's branding files (logo, profile picture, banners). The
// branding object itself lives in projects.branding_json and is saved through
// updateProject, so every change is in the project's history.
import type { BrandFile } from "../../../../shared/domain/branding";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { IMAGE_TYPES, type StoredPicture, putContentAddressed, readPicture } from "../../platform/storage";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { recordAsset } from "../assets";
import { brandFileKind, parseBrandUploadId, withPendingSlot } from "./branding.rules";
import type { ProjectRow } from "./projects.repo";
import { findProject, getProjectRow, updateProject } from "./projects.service";
import { brandingOf } from "./settings.rules";

const MAX_BRAND_FILE = 15 * 1024 * 1024;
const MAX_BRAND_FILES = 30;

// Store bytes in R2 under their content hash (the same place dashboard uploads go).
async function storeBrandBytes(env: Env, file: { bytes: ArrayBuffer; contentType: string; name: string }): Promise<{ key: string; contentType: string; size: number }> {
  const type = file.contentType.split(";")[0].trim().toLowerCase();
  const ext = IMAGE_TYPES[type];
  if (!ext) throw fail(415, "Upload a PNG, JPG, WebP, GIF or SVG image, with a matching Content-Type.");
  if (!file.bytes.byteLength) throw fail(400, "That file is empty.");
  if (file.bytes.byteLength > MAX_BRAND_FILE) throw fail(413, "That image is over 15 MB. Export a smaller one.");
  const key = await putContentAddressed(env, file.bytes, type, ext);
  await recordAsset(env, { key, contentType: type, size: file.bytes.byteLength, name: file.name.slice(0, 200), uploadedBy: null });
  return { key, contentType: type, size: file.bytes.byteLength };
}

/** A new slot that a signed upload fills in later (add_branding_file), recorded and logged; the caller hands out the link. */
export async function startBrandUpload(env: Env, input: { project: unknown; kind?: unknown; label?: unknown; note?: unknown }, actor: Actor): Promise<{ row: ProjectRow; file: BrandFile }> {
  const before = await findProject(env, input.project);
  const row = await getProjectRow(env, before.id);
  const b = brandingOf(row);
  if (b.files.length >= MAX_BRAND_FILES) throw fail(400, "This project already has 30 branding files. Remove some on the Branding tab first.");
  const kind = brandFileKind(input.kind);
  const file: BrandFile = { id: newId("bf"), kind, label: text(input.label, 120), key: "", contentType: "", size: 0, addedAt: now() };
  // Drop pending slots older than a day so abandoned uploads do not pile up.
  const saved = await updateProject(env, { id: row.id, changes: { branding: { files: withPendingSlot(b.files, file, Date.now()) } }, note: text(input.note, 300) || `Started uploading a ${kind}` }, actor);
  await logActivity(env, actor, { action: "saved", entityType: "project", entityId: saved.id, projectId: saved.id, summary: `Started uploading branding for ${saved.name}: ${file.label || file.kind}` });
  return { row: saved, file };
}

/** The upload through a branding file's signed link: fills its slot once. */
export async function attachBrandFile(env: Env, upload: { id: string; bytes: ArrayBuffer; contentType: string }): Promise<{ project: string; file: string; key: string; contentType: string; size: number }> {
  const { projectId, fileId } = parseBrandUploadId(upload.id);
  const row = await getProjectRow(env, projectId);
  const b = brandingOf(row);
  const file = b.files.find((f) => f.id === fileId);
  if (!file) throw fail(404, "That upload slot no longer exists. Ask for a new link.");
  if (file.key) throw fail(409, "This file is already uploaded. Add a new branding file instead of replacing one.");
  const stored = await storeBrandBytes(env, { bytes: upload.bytes, contentType: upload.contentType, name: file.label });
  const files = b.files.map((f) => (f.id === fileId ? { ...f, ...stored } : f));
  await updateProject(env, { id: row.id, changes: { branding: { files } }, note: `Uploaded ${file.label || file.kind}` }, { kind: "claude", id: null, name: "Claude (file upload)" });
  return { project: row.slug, file: fileId, ...stored };
}

/** Drop one file from the Branding tab (remove_branding_file), recorded and logged. */
export async function removeBrandFile(env: Env, input: { project: unknown; fileId: string; note: string }, actor: Actor): Promise<ProjectRow> {
  const before = await findProject(env, input.project);
  const b = brandingOf(before);
  const file = b.files.find((f) => f.id === input.fileId);
  if (!file) throw fail(404, `This project has no branding file \`${input.fileId}\`.`);
  const row = await updateProject(env, { id: before.id, changes: { branding: { files: b.files.filter((f) => f.id !== input.fileId) } }, note: input.note || `Removed ${file.label || file.kind}` }, actor);
  await logActivity(env, actor, { action: "saved", entityType: "project", entityId: row.id, projectId: row.id, summary: `Removed a branding file from ${row.name}` });
  return row;
}

/** One uploaded branding file read from storage, with the caption a tool shows above it. */
export async function readBrandFile(env: Env, input: { project: unknown; fileId: string }): Promise<{ caption: string; contentType: string; picture: StoredPicture }> {
  const row = await findProject(env, input.project);
  const file = brandingOf(row).files.find((f) => f.id === input.fileId);
  if (!file) throw fail(404, "This project has no branding file with that id.");
  if (!file.key) throw fail(409, "That file was never uploaded.");
  const picture = await readPicture(env, file.key, file.contentType);
  if (!picture) throw fail(404, "The file is missing from storage.");
  return { caption: `${file.kind}: ${file.label}`, contentType: file.contentType, picture };
}
