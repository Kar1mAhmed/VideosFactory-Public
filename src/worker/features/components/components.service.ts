// Components: reusable code pieces (a character rig, a set, a stamp, a counter)
// kept as versioned packages, so a session on any machine can fetch one instead
// of rebuilding it. scripts/save-component.mjs uploads a component from
// remotion/src/components/<slug>/ and scripts/get-component.mjs writes one back.
//
// Storage is shared with source packages: each file is one R2 object under its
// content hash (sources/blobs/<sha256>), a version is a list of path -> hash in
// D1, and a media file is a pointer to the sound or image library.
//
// A component belongs to exactly one project. Every channel has its own
// characters and look, so nothing is shared or copied between projects.
// This file: the components themselves, reading a version, and which videos used them.

import { COMPONENT_KINDS, type ComponentPatchInput } from "../../../../shared/contracts/components";
import type { SourceCommitResult } from "../../../../shared/contracts/sources";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { findProject, getProjectRow } from "../projects";
import { type SourceFile, fileType, findPackageFile, isTextFile, readStoredText, saveSourceFromLink, versionNumber } from "../sources";
import * as repo from "./components.repo";
import type { ComponentRow, ComponentUseRow, ComponentVersionListRow, ComponentVersionRow } from "./components.repo";
import type { ComponentDetail, LoadedComponent } from "./components.types";

export { COMPONENT_KINDS };
export type { ComponentKind } from "../../../../shared/contracts/components";
export type { ComponentDetail, LoadedComponent };

/** Where a component's code and media live in the renderer repo. */
export const componentDirs = (slug: string) => ({ src: `remotion/src/components/${slug}/`, pub: `remotion/public/components/${slug}/` });

/** Find a component by its id (cmp_…) or its slug. */
export async function getComponentRow(env: Env, ref: unknown): Promise<ComponentRow> {
  const key = text(ref, 80).replace(/@\d+$/, "");
  if (!key) throw fail(400, "Say which component: pass its slug or its id (cmp_…).");
  const row = await repo.findActiveComponent(env.DB, key, key.toLowerCase());
  if (!row) throw fail(404, `No component "${key}". Find one with search_components.`);
  return row;
}

interface ComponentFilter {
  /** Only this project's components. */
  projectId?: string;
  kind?: string;
  query?: string;
  includeRetired?: boolean;
}

export async function listComponents(env: Env, filter: ComponentFilter = {}): Promise<ComponentRow[]> {
  // Every word must appear in the name, the slug, the summary, the use notes or COMPONENT.md.
  return repo.listSavedComponents(env.DB, {
    projectId: filter.projectId,
    kind: filter.kind && (COMPONENT_KINDS as readonly string[]).includes(filter.kind) ? filter.kind : undefined,
    words: (filter.query ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6),
    includeRetired: filter.includeRetired,
  });
}

/** search_components: a project's components (id, slug or name), which are the only ones its videos use. */
export async function searchProjectComponents(env: Env, project: unknown, filter: Omit<ComponentFilter, "projectId">): Promise<ComponentRow[]> {
  if (!project) throw fail(400, "Pass the project. A video uses only its own project's components.");
  const projectId = (await findProject(env, project)).id;
  return listComponents(env, { ...filter, projectId });
}

const kindOf = (v: unknown, fallback = "prop") => ((COMPONENT_KINDS as readonly unknown[]).includes(v) ? (v as string) : fallback);

async function createComponent(env: Env, input: Record<string, unknown>, actor: Actor): Promise<ComponentRow> {
  const name = text(input.name, 80);
  if (!name) throw fail(400, 'Give the component a name, e.g. "Manqool mascot".');
  const summary = text(input.summary, 500);
  if (summary.length < 30)
    throw fail(400, "Give a summary of one or two sentences: what the piece is and what it can do. It is how the next session decides whether to open it.");
  const slug = slugify(text(input.slug, 60) || name, "component").slice(0, 60);
  if (!/^[a-z][a-z0-9-]*$/.test(slug))
    throw fail(400, `"${slug}" cannot be a folder name. Pass \`slug\` in lowercase Latin letters, digits and hyphens, e.g. manqool-mascot.`);
  if (await repo.findComponentBySlug(env.DB, slug))
    throw fail(409, `A component "${slug}" already exists. To save a new version of it pass it as \`component\`; for a different piece choose another slug.`);
  if (!input.project) throw fail(400, "A component belongs to one project. Pass `project`.");
  const project = await getProjectRow(env, text(input.project, 80));

  let forkedFrom: string | null = null;
  let forkedVersion: number | null = null;
  if (input.forkOf) {
    const base = await getComponentRow(env, input.forkOf);
    if (base.project_id !== project.id)
      throw fail(
        400,
        `${base.slug} belongs to another project. Every project has its own characters and look, so a component is never taken from another project: build this project's own.`,
      );
    forkedFrom = base.id;
    forkedVersion = base.current_version;
  }
  const id = newId("cmp");
  await repo.insertComponent(env.DB, {
    id,
    slug,
    name,
    kind: kindOf(input.kind),
    projectId: project.id,
    summary,
    useWhen: text(input.useWhen, 400),
    avoidWhen: text(input.avoidWhen, 400),
    forkedFrom,
    forkedVersion,
    originSource: text(input.originSource, 60) || null,
    createdBy: actor.id,
    at: now(),
  });
  return getComponentRow(env, id);
}

/** Register a new component and log it (save_component without `component`). */
export async function registerComponent(env: Env, input: Record<string, unknown>, actor: Actor): Promise<ComponentRow> {
  const row = await createComponent(env, input, actor);
  await logActivity(env, actor, {
    action: "created",
    entityType: "component",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Registered the component ${row.name} (${row.slug})`,
  });
  return row;
}

export async function updateComponent(env: Env, ref: unknown, input: Record<string, unknown>): Promise<ComponentRow> {
  const row = await getComponentRow(env, ref);
  const name = input.name !== undefined ? text(input.name, 80) : row.name;
  if (!name) throw fail(400, "Give the component a name.");
  const status = input.status === "active" || input.status === "retired" ? input.status : row.status;
  const always = typeof input.alwaysUse === "boolean" ? (input.alwaysUse ? 1 : 0) : row.always_use;
  await repo.updateComponentDetails(env.DB, row.id, {
    name,
    kind: input.kind !== undefined ? kindOf(input.kind, row.kind) : row.kind,
    summary: input.summary !== undefined ? text(input.summary, 500) || row.summary : row.summary,
    useWhen: input.useWhen !== undefined ? text(input.useWhen, 400) : row.use_when,
    avoidWhen: input.avoidWhen !== undefined ? text(input.avoidWhen, 400) : row.avoid_when,
    // A retired piece is never binding.
    alwaysUse: status === "retired" ? 0 : always,
    status,
    at: now(),
  });
  return getComponentRow(env, row.id);
}

/** Change what is written about a component, or its status, and log it. `note`, when given, says why. */
export async function editComponent(
  env: Env,
  edit: { component: unknown; changes: ComponentPatchInput | Record<string, unknown>; note?: string },
  actor: Actor,
): Promise<ComponentRow> {
  const { component: ref, changes: input, note } = edit;
  const i = input as Record<string, unknown>;
  const row = await updateComponent(env, ref, {
    name: i.name,
    kind: i.kind,
    summary: i.summary,
    useWhen: i.useWhen,
    avoidWhen: i.avoidWhen,
    alwaysUse: i.alwaysUse,
    status: i.status,
  });
  await logActivity(env, actor, {
    action: "saved",
    entityType: "component",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Updated the component ${row.name}${note !== undefined ? `: ${note}` : ""}`,
  });
  return row;
}

/** Remove a component from every list. Its versions stay in storage; videos keep their own copies. */
async function archiveComponent(env: Env, ref: unknown): Promise<ComponentRow> {
  const row = await getComponentRow(env, ref);
  await repo.archiveComponentRow(env.DB, row.id, now());
  return row;
}

/** Archive a component and log it (DELETE /api/components/:id). */
export async function removeComponent(env: Env, ref: unknown, actor: Actor): Promise<void> {
  const row = await archiveComponent(env, ref);
  await logActivity(env, actor, {
    action: "removed",
    entityType: "component",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the component ${row.name}`,
  });
}

// ---------------- reading ----------------

export async function getComponentVersionRow(env: Env, componentId: string, version: number): Promise<ComponentVersionRow> {
  const row = await repo.findComponentVersion(env.DB, componentId, version);
  if (!row) throw fail(404, `The component has no version ${version}.`);
  return row;
}

export async function loadComponent(env: Env, ref: unknown, version?: unknown): Promise<LoadedComponent> {
  const component = await getComponentRow(env, ref);
  if (!component.current_version)
    throw fail(404, `The component ${component.slug} was registered but its files were never uploaded. Run the save command from save_component.`);
  const row = await getComponentVersionRow(env, component.id, versionNumber(version) ?? component.current_version);
  return { component, version: row, files: parseJson<SourceFile[]>(row.files_json, []), meta: parseJson<Record<string, unknown>>(row.meta_json, {}) };
}

export const listComponentVersions = (env: Env, componentId: string): Promise<ComponentVersionListRow[]> => repo.listComponentVersionRows(env.DB, componentId);

/** GET /api/components/:id: the version asked for (default the current one), every version, and the videos that used it. */
export async function getComponentDetail(env: Env, ref: unknown, version?: unknown): Promise<ComponentDetail> {
  const loaded = await loadComponent(env, ref, version);
  const [versions, uses] = await Promise.all([listComponentVersions(env, loaded.component.id), componentUses(env, loaded.component.id)]);
  return { loaded, versions, uses };
}

/** Bring an older version back as a new one, so nothing is lost. */
export async function restoreComponentVersion(env: Env, ref: unknown, version: unknown, actor: Actor): Promise<{ component: ComponentRow; version: number }> {
  const loaded = await loadComponent(env, ref, version);
  const { component, version: old } = loaded;
  if (old.version === component.current_version) throw fail(409, `Version ${old.version} is already the current one.`);
  const next = component.current_version + 1;
  await repo.insertComponentVersionAndBump(env.DB, {
    componentId: component.id,
    version: next,
    note: `Restored version ${old.version}`,
    docs: old.docs_md,
    metaJson: old.meta_json,
    filesJson: old.files_json,
    fileCount: old.file_count,
    size: old.size,
    createdBy: actor.id,
    at: now(),
  });
  const restored = { component: await getComponentRow(env, component.id), version: next };
  await logActivity(env, actor, {
    action: "saved",
    entityType: "component",
    entityId: restored.component.id,
    projectId: restored.component.project_id,
    summary: `Restored ${restored.component.name} to version ${version} (now v${next})`,
  });
  return restored;
}

export const findComponentFile = (loaded: LoadedComponent, path: string): SourceFile => findPackageFile(loaded.files, path, "component");

export async function readComponentText(env: Env, file: SourceFile): Promise<string> {
  if (!isTextFile(file.path))
    throw fail(415, `${file.path} is not a text file (${fileType(file.path)}, ${file.origin}). Fetch the component to get it on disk.`);
  return readStoredText(env, file);
}

/** The preview picture's bytes, or null when it is missing from storage. */
export async function readComponentPreview(env: Env, row: ComponentRow): Promise<ArrayBuffer | null> {
  if (!row.preview_key) return null;
  const object = await env.ASSETS_BUCKET.get(row.preview_key);
  return object ? object.arrayBuffer() : null;
}

// ---------------- use ----------------

/**
 * Note which components a saved video source used. save-source.mjs reads the
 * stamp in each remotion/src/components/<slug>/ folder the video imports from
 * and sends the list in the manifest's meta.
 */
export async function recordComponentUses(env: Env, use: { sourceId: string; sourceVersion: number; list: unknown }): Promise<number> {
  const { sourceId, sourceVersion, list } = use;
  if (!Array.isArray(list) || !sourceVersion) return 0;
  let n = 0;
  for (const raw of list.slice(0, 60)) {
    const u = (raw ?? {}) as Record<string, unknown>;
    const version = versionNumber(u.version);
    const id = text(u.id, 60) || text(u.slug, 80);
    if (!id || !version) continue;
    const row = await repo.findComponentIdByRef(env.DB, id);
    if (!row) continue;
    await repo.upsertComponentUse(env.DB, { componentId: row.id, version, sourceId, sourceVersion, modified: u.modified ? 1 : 0, at: now() });
    n++;
  }
  return n;
}

/** The video sources that used a component, newest first. */
export const componentUses = (env: Env, componentId: string): Promise<ComponentUseRow[]> => repo.listComponentUseRows(env.DB, componentId);

/** How many components are saved and active, in every project. */
export async function countSavedComponents(env: Env): Promise<number> {
  return (await repo.countSavedActiveComponents(env.DB))?.n ?? 0;
}

/**
 * POST /api/dl/sources/:id/commit: a source package version saved through its signed link, and
 * the components its manifest names recorded as used by that version. Composed here because
 * components build on sources: sources never names components.
 */
export async function saveSourceRecordingComponents(
  env: Env,
  input: { id: string; readManifest: () => Promise<Record<string, unknown>>; voiceoverId: string },
): Promise<SourceCommitResult> {
  const { result, sourceId, componentsUsed } = await saveSourceFromLink(env, input);
  if (result.ok && result.version) await recordComponentUses(env, { sourceId, sourceVersion: result.version, list: componentsUsed }).catch(() => 0);
  return result;
}
