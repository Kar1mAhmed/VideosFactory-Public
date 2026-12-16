// Styles: versioned packages (tokens, guides, assets), library and per-project copies, forks,
// saves with a base version check, and restore. The library actions people and Claude take
// (add, publish, patch, attach a picture, remove) are in library.service.ts.
import type { StyleVersionEntry } from "../../../../shared/contracts/styles";
import { normalizePackage, type StylePackage } from "../../../../shared/domain/style";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import {
  type StyleRow,
  type StyleVersionRow,
  type StyleWithTokensRow,
  archiveStyleRow,
  listLibrarySlugsEver,
  findStyleByIdOrSlug,
  findStyleNameAndVersion,
  findStyleVersion,
  insertStyle,
  insertStyleVersion,
  librarySlugTaken,
  listStyleVersions,
  listStylesWithTokens,
} from "./styles.repo";
import { requireExampleFrames, restoreVersionOf } from "./styles.rules";
import type { LoadedStyle, StyleDetail } from "./styles.types";

export type { StyleRow, StyleWithTokensRow } from "./styles.repo";
export type { LoadedStyle, StyleDetail } from "./styles.types";

function toPackage(row: StyleVersionRow): StylePackage {
  return normalizePackage({
    tokens: parseJson(row.tokens_json, {}),
    docs: parseJson(row.docs_json, []),
    assets: parseJson(row.assets_json, []),
    components: parseJson(row.components_json, []),
  });
}

export async function getStyleRow(env: Env, idOrSlug: string): Promise<StyleRow> {
  const row = await findStyleByIdOrSlug(env.DB, idOrSlug);
  if (!row) throw fail(404, "That style does not exist.");
  return row;
}

export async function loadStyle(env: Env, idOrSlug: string, version?: number): Promise<LoadedStyle> {
  const style = await getStyleRow(env, idOrSlug);
  const v = version ?? style.current_version;
  const row = await findStyleVersion(env.DB, style.id, v);
  if (!row) throw fail(404, `Version ${v} of that style does not exist.`);
  return { style, version: v, package: toPackage(row), note: row.note, savedAt: row.created_at, savedBy: row.created_by_name };
}

export const listVersions = (env: Env, styleId: string): Promise<StyleVersionEntry[]> => listStyleVersions(env.DB, styleId);

// Cards need the tokens to draw a thumbnail, so lists carry them.
/** The styles of a scope; with `ownerId` (a creator), the styles that creator made and the team's. */
export const listStyles = (env: Env, scope: "library" | "project" = "library", ownerId?: string): Promise<StyleWithTokensRow[]> =>
  listStylesWithTokens(env.DB, scope, ownerId);

/** One version of a style as the style page shows it, with every version. */
export async function getStyleDetail(env: Env, idOrSlug: string, version?: number): Promise<StyleDetail> {
  const loaded = await loadStyle(env, idOrSlug, version);
  return { loaded, versions: await listVersions(env, loaded.style.id) };
}

/** Any style by id, archived ones too, with its name and current version; null when there is none. */
export const findStyleSummary = (env: Env, id: string): Promise<{ id: string; name: string; current_version: number } | null> =>
  findStyleNameAndVersion(env.DB, id);

async function freeLibrarySlug(env: Env, name: string): Promise<string> {
  const base = slugify(name, "style");
  for (let i = 0; i < 30; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    if (!(await librarySlugTaken(env.DB, slug))) return slug;
  }
  return `${base}-${newId("x").slice(2, 8)}`;
}

/** A new style at version 1. Not logged: the seed and project creation use it too. */
export async function createStyle(
  env: Env,
  input: {
    name: string;
    summary: string;
    scope: "library" | "project";
    projectId?: string | null;
    slug?: string;
    origin?: { id: string; version: number } | null;
    package: unknown;
    note: string;
  },
  actor: Actor,
): Promise<StyleRow> {
  const id = newId("sty");
  const pkg = normalizePackage(input.package);
  const slug = input.scope === "library" ? (input.slug ?? (await freeLibrarySlug(env, input.name))) : slugify(input.name, "style");
  await insertStyle(
    env.DB,
    {
      id,
      slug,
      name: input.name,
      summary: input.summary,
      scope: input.scope,
      projectId: input.projectId ?? null,
      originId: input.origin?.id ?? null,
      originVersion: input.origin?.version ?? null,
    },
    { id: newId("sv"), pkg, note: input.note, actor, at: now() },
  );
  return await getStyleRow(env, id);
}

// A full copy. Because binary files are content-addressed, copying a style
// copies no files: the new version points at the same R2 objects.
export async function forkStyle(
  env: Env,
  sourceIdOrSlug: string,
  target: { scope: "library" | "project"; projectId?: string | null; name?: string; summary?: string },
  actor: Actor,
): Promise<StyleRow> {
  const src = await loadStyle(env, sourceIdOrSlug);
  // A project works from real frames of its style, so a library style without them cannot be picked.
  if (target.scope === "project" && src.style.scope === "library") requireExampleFrames(src.style.name, src.package.assets);
  return createStyle(
    env,
    {
      name: target.name ?? src.style.name,
      summary: target.summary ?? src.style.summary,
      scope: target.scope,
      projectId: target.projectId,
      origin: { id: src.style.origin_style_id && src.style.scope === "project" ? src.style.origin_style_id : src.style.id, version: src.version },
      package: src.package,
      note: `Copied from ${src.style.name} v${src.version}`,
    },
    actor,
  );
}

/** A new version; refused when someone saved since `baseVersion`. Not logged: the callers log what they did. */
export async function saveStyle(
  env: Env,
  idOrSlug: string,
  input: { name?: string; summary?: string; package: unknown; note?: string; baseVersion?: number },
  actor: Actor,
): Promise<LoadedStyle> {
  const style = await getStyleRow(env, idOrSlug);
  if (input.baseVersion !== undefined && input.baseVersion !== style.current_version) {
    throw fail(409, `Someone saved version ${style.current_version} while you were editing. Reload to see it, then apply your changes again.`);
  }
  const next = style.current_version + 1;
  const pkg = normalizePackage(input.package);
  const name = (input.name ?? style.name).trim().slice(0, 80) || style.name;
  const summary = (input.summary ?? style.summary).trim().slice(0, 400);
  try {
    // Two simultaneous saves both try to insert the same version number; the
    // UNIQUE (style_id, version) constraint rolls the loser's batch back.
    await insertStyleVersion(env.DB, { id: style.id, name, summary, version: next }, { id: newId("sv"), pkg, note: input.note ?? "", actor, at: now() });
  } catch (err) {
    if (String(err).includes("UNIQUE")) throw fail(409, "Someone else saved at the same moment. Reload and try again.");
    throw err;
  }
  return loadStyle(env, style.id);
}

/** Bring back an old version as a new one, so nothing is lost. */
export async function restoreStyle(env: Env, input: { style: string; version: unknown }, actor: Actor): Promise<LoadedStyle> {
  const version = restoreVersionOf(input.version);
  const old = await loadStyle(env, input.style, version);
  return saveStyle(env, old.style.id, { package: old.package, note: `Restored version ${version}` }, actor);
}

/** Put a project's old style copy away when the project moves to a new one. Not logged: the project change is. */
export async function archiveStyleCopy(env: Env, id: string): Promise<void> {
  await archiveStyleRow(env.DB, id, now());
}

/** The slugs of every library style, archived ones too: something a person removed stays removed. */
export const libraryStyleSlugs = async (env: Env): Promise<Set<string>> => new Set((await listLibrarySlugsEver(env.DB)).map((r) => r.slug));
