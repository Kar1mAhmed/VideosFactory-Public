// Source packages: the code and documents a video was built from. A session
// saves one after the final render (scripts/save-source.mjs in the renderer
// repo), so the video can later be edited, translated, remixed or rendered
// again, even after its MP4 was removed to save space.
//
// Storage: every file is one R2 object named by its content hash
// (sources/blobs/<sha256>), so a file shared by many videos, or unchanged
// between versions, is stored once. A version is a list of path -> hash kept
// in D1. Audio that is already in the sound library or is the registered
// voiceover is not copied: the entry points at the existing object.
// This file: the packages themselves, reading a version, and tying videos to them.

import { SOURCE_RELATIONS } from "../../../../shared/contracts/sources";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { countVideosWithoutFile, findActiveVideo, findVideoSource, linkSourceToVideo, listVideosOfPackage } from "../media";
import { findProject, getProjectRow } from "../projects";
import { readStoredText, resolveLate } from "./library.service";
import * as repo from "./sources.repo";
import type { SourceRow, VersionListRow, VersionRow } from "./sources.repo";
import { type SourceFile, fileType, findPackageFile, isTextFile, versionNumber } from "./sources.rules";
import type { LoadedSource, SourceDetail, SourceLinks } from "./sources.types";

export const RELATIONS = SOURCE_RELATIONS;
type Relation = (typeof RELATIONS)[number];

/** Find a package by its own id, or by the id of a video made from it. */
export async function getSourceRow(env: Env, ref: string): Promise<SourceRow> {
  let id = text(ref, 60);
  if (!id) throw fail(400, "Say which source: pass its id (src_…) or the id of a video made from it.");
  if (id.startsWith("vid_")) {
    const video = await findVideoSource(env, id);
    if (!video) throw fail(404, `No video with the id "${id}".`);
    if (!video.source_id) throw fail(404, `The video ${id} has no saved source. It was made before sources were kept, or the save step was skipped.`);
    id = video.source_id;
  }
  const row = await repo.findActiveSourceById(env.DB, id);
  if (!row) throw fail(404, `No source with the id "${id}".`);
  return row;
}

export async function listSources(env: Env, filter: { projectId?: string; query?: string; language?: string } = {}): Promise<SourceRow[]> {
  // Every word must appear somewhere in the title, the summary or SOURCE.md.
  const words = (filter.query ?? "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  return repo.listActiveSources(env.DB, { projectId: filter.projectId, language: filter.language, words });
}

async function createSource(env: Env, input: Record<string, unknown>, actor: Actor): Promise<SourceRow> {
  const project = await getProjectRow(env, text(input.project, 80));
  const title = text(input.title, 140);
  if (!title) throw fail(400, "Give the source a title: normally the video's title.");
  let parentId: string | null = null;
  let parentVersion: number | null = null;
  let relation: "" | Relation = "";
  if (input.parent) {
    const parent = await getSourceRow(env, text(input.parent, 60));
    parentId = parent.id;
    parentVersion =
      typeof input.parentVersion === "number" && input.parentVersion >= 1 && input.parentVersion <= parent.current_version
        ? Math.round(input.parentVersion)
        : parent.current_version;
    relation = (RELATIONS as readonly unknown[]).includes(input.relation) ? (input.relation as Relation) : "remix";
  }
  const id = newId("src");
  await repo.insertSource(env.DB, {
    id,
    projectId: project.id,
    title,
    summary: text(input.summary, 600),
    language: text(input.language, 20) || project.language,
    parentId,
    parentVersion,
    relation,
    createdBy: actor.id,
    at: now(),
  });
  return getSourceRow(env, id);
}

async function updateSource(env: Env, id: string, input: Record<string, unknown>): Promise<SourceRow> {
  const row = await getSourceRow(env, id);
  const title = input.title !== undefined ? text(input.title, 140) : row.title;
  if (!title) throw fail(400, "Give the source a title.");
  await repo.updateSourceDetails(env.DB, row.id, {
    title,
    summary: input.summary !== undefined ? text(input.summary, 600) : row.summary,
    language: input.language !== undefined ? text(input.language, 20) : row.language,
    at: now(),
  });
  return getSourceRow(env, row.id);
}

/** Packages with at least one saved version, for one project (id, slug or name) or all: what a session may open. */
export async function listSavedSources(env: Env, filter: { project?: unknown; query?: string; language?: string }): Promise<SourceRow[]> {
  const projectId = filter.project ? (await findProject(env, filter.project)).id : undefined;
  return (await listSources(env, { projectId, query: filter.query, language: filter.language })).filter((s) => s.current_version > 0);
}

interface SourceSaveInput {
  source?: unknown;
  project?: unknown;
  title?: unknown;
  summary?: unknown;
  language?: unknown;
  madeFrom?: unknown;
  relation?: unknown;
}

/**
 * save_video_source: with `source`, the package a new version goes to (its title, summary and
 * language updated when given); without, a new package of `project` named `title`, linked to
 * `madeFrom` when given.
 */
export async function openSourceForSave(env: Env, input: SourceSaveInput, actor: Actor): Promise<{ row: SourceRow; created: boolean }> {
  if (input.source) {
    const row = await getSourceRow(env, text(input.source, 60));
    const patch: Record<string, unknown> = {};
    for (const k of ["title", "summary", "language"] as const) if (input[k] !== undefined) patch[k] = input[k];
    return { row: Object.keys(patch).length ? await updateSource(env, row.id, patch) : row, created: false };
  }
  if (!input.project || !input.title) throw fail(400, "For a new package pass project and title. To save a new version of an existing one pass source.");
  const project = await findProject(env, input.project);
  const row = await createSource(
    env,
    { project: project.id, title: input.title, summary: input.summary, language: input.language, parent: input.madeFrom, relation: input.relation },
    actor,
  );
  return { row, created: true };
}

async function archiveSource(env: Env, id: string): Promise<SourceRow> {
  const row = await getSourceRow(env, id);
  if (await countVideosWithoutFile(env, row.id)) throw fail(409, "A video whose file was removed depends on this source: it is the only copy left. Keep it.");
  await repo.archiveSourceRow(env.DB, row.id, now());
  return row;
}

/** Take a package off the dashboard, with a line in the activity log. */
export async function removeSource(env: Env, id: string, actor: Actor): Promise<void> {
  const row = await archiveSource(env, id);
  await logActivity(env, actor, {
    action: "removed",
    entityType: "source",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the source of ${row.title}`,
  });
}

// ---------------- reading ----------------

export async function getVersionRow(env: Env, sourceId: string, version: number): Promise<VersionRow> {
  const row = await repo.findVersion(env.DB, sourceId, version);
  if (!row) throw fail(404, `The source ${sourceId} has no version ${version}.`);
  return row;
}

export type { LoadedSource, SourceDetail, SourceLinks };

export async function loadSource(env: Env, ref: string, version?: unknown): Promise<LoadedSource> {
  const source = await getSourceRow(env, ref);
  if (!source.current_version)
    throw fail(404, `The source ${source.id} was registered but its files were never uploaded. Run the save command from save_video_source.`);
  const row = await getVersionRow(env, source.id, versionNumber(version) ?? source.current_version);
  return {
    source,
    version: row,
    files: await resolveLate(env, row, parseJson<SourceFile[]>(row.files_json, [])).catch(() => parseJson<SourceFile[]>(row.files_json, [])),
    meta: parseJson<Record<string, unknown>>(row.meta_json, {}),
  };
}

export const listSourceVersions = (env: Env, sourceId: string): Promise<VersionListRow[]> => repo.listVersions(env.DB, sourceId);

/** Packages made from this one, and the videos rendered from it. */
export async function sourceLinks(env: Env, sourceId: string): Promise<SourceLinks> {
  const [children, videos] = await Promise.all([repo.listChildSources(env.DB, sourceId), listVideosOfPackage(env, sourceId)]);
  return { children, videos };
}

/** GET /api/sources/:id: the version asked for (default the current one), every version, and what is linked to it. */
export async function getSourceDetail(env: Env, ref: string, version?: unknown): Promise<SourceDetail> {
  const loaded = await loadSource(env, ref, version);
  const [versions, links] = await Promise.all([listSourceVersions(env, loaded.source.id), sourceLinks(env, loaded.source.id)]);
  return { loaded, versions, links };
}

export const findFile = (loaded: LoadedSource, path: string): SourceFile => findPackageFile(loaded.files, path, "source");

export async function readSourceText(env: Env, file: SourceFile): Promise<string> {
  if (!isTextFile(file.path))
    throw fail(415, `${file.path} is not a text file (${fileType(file.path)}, ${file.size} bytes, ${file.origin}). Restore the package to get it on disk.`);
  return readStoredText(env, file);
}

// ---------------- videos ----------------

/** Tie a video to the version of the package it was rendered from. */
export async function linkVideoSource(env: Env, videoId: string, sourceRef: string, version?: unknown): Promise<{ sourceId: string; version: number }> {
  const loaded = await loadSource(env, sourceRef, version);
  const video = await findActiveVideo(env, videoId);
  if (!video) throw fail(404, `No video with the id "${videoId}".`);
  if (video.project_id !== loaded.source.project_id) throw fail(400, "That source belongs to another project.");
  await linkSourceToVideo(env, video.id, { id: loaded.source.id, version: loaded.version.version });
  return { sourceId: loaded.source.id, version: loaded.version.version };
}
