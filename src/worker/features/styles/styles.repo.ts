// SQL of styles: the styles table and style_versions. Rows in, rows out; the rules are in
// styles.service.ts.
import type { StyleScope, StyleVersionEntry } from "../../../../shared/contracts/styles";
import type { StylePackage } from "../../../../shared/domain/style";
import { all, batch, first, run } from "../../platform/db";
import type { Actor } from "../../platform/env";

export interface StyleRow {
  id: string;
  slug: string;
  name: string;
  summary: string;
  scope: StyleScope;
  project_id: string | null;
  /** The creator a library style belongs to; null for the team's library and for project copies. */
  owner_id: string | null;
  origin_style_id: string | null;
  origin_version: number | null;
  current_version: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface StyleVersionRow {
  version: number;
  tokens_json: string;
  docs_json: string;
  assets_json: string;
  components_json: string;
  note: string;
  created_by_kind: string;
  created_by_name: string;
  created_at: string;
}

/** A style by id, or a library style by slug (project copies share their library style's slug). */
export const findStyleByIdOrSlug = (db: D1Database, idOrSlug: string) =>
  first<StyleRow>(db, "SELECT * FROM styles WHERE archived_at IS NULL AND (id = ?1 OR (slug = ?1 AND scope = 'library')) LIMIT 1", idOrSlug);

export const findStyleVersion = (db: D1Database, styleId: string, version: number) =>
  first<StyleVersionRow>(db, "SELECT * FROM style_versions WHERE style_id = ? AND version = ?", styleId, version);

export const listStyleVersions = (db: D1Database, styleId: string) =>
  all<StyleVersionEntry>(
    db,
    "SELECT version, note, created_by_kind, created_by_name, created_at FROM style_versions WHERE style_id = ? ORDER BY version DESC LIMIT 50",
    styleId,
  );

/** The styles of one scope at their current version, with the tokens and assets a card needs. */
/** A style with the tokens and assets of its current version (cards draw a thumbnail from them). */
export type StyleWithTokensRow = StyleRow & { tokens_json: string; assets_json: string };

/** With `ownerId` (a creator), only the styles that creator made and the team's own (no owner): never another creator's. */
export const listStylesWithTokens = (db: D1Database, scope: "library" | "project", ownerId?: string) =>
  all<StyleWithTokensRow>(
    db,
    `SELECT s.id, s.slug, s.name, s.summary, s.scope, s.project_id, s.owner_id, s.current_version, s.updated_at,
            v.tokens_json, v.assets_json
       FROM styles s JOIN style_versions v ON v.style_id = s.id AND v.version = s.current_version
      WHERE s.scope = ? AND s.archived_at IS NULL${ownerId ? " AND (s.owner_id = ? OR s.owner_id IS NULL)" : ""}
      ORDER BY s.created_at ASC`,
    scope,
    ...(ownerId ? [ownerId] : []),
  );

export const librarySlugTaken = async (db: D1Database, slug: string): Promise<boolean> =>
  Boolean(await first(db, "SELECT 1 FROM styles WHERE slug = ? AND scope = 'library' AND archived_at IS NULL", slug));

/** Any style by id, archived or not: the library style a copy came from. */
export const findStyleNameAndVersion = (db: D1Database, id: string) =>
  first<{ id: string; name: string; current_version: number }>(db, "SELECT id, name, current_version FROM styles WHERE id = ?", id);

/** The project a project copy belongs to (read here because projects depends on styles, not the other way). */

/** A version of a style as saved: its package, the note, who saved it and when. */
interface StyleVersionSave {
  /** The id of the style_versions row. */
  id: string;
  pkg: StylePackage;
  note: string;
  actor: Actor;
  at: string;
}

const versionInsert = (db: D1Database, styleId: string, version: number, v: StyleVersionSave) =>
  db
    .prepare(
      `INSERT INTO style_versions (id, style_id, version, tokens_json, docs_json, assets_json, components_json, note, created_by, created_by_kind, created_by_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      v.id,
      styleId,
      version,
      JSON.stringify(v.pkg.tokens),
      JSON.stringify(v.pkg.docs),
      JSON.stringify(v.pkg.assets),
      JSON.stringify(v.pkg.components),
      v.note.slice(0, 300),
      v.actor.id,
      v.actor.kind,
      v.actor.name,
      v.at,
    );

/** A new style and its version 1, in one batch. */
export async function insertStyle(
  db: D1Database,
  style: {
    id: string;
    slug: string;
    name: string;
    summary: string;
    scope: "library" | "project";
    projectId: string | null;
    originId: string | null;
    originVersion: number | null;
  },
  v1: StyleVersionSave,
): Promise<void> {
  await batch(db, [
    db
      .prepare(
        `INSERT INTO styles (id, slug, name, summary, scope, project_id, owner_id, origin_style_id, origin_version, current_version, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      )
      .bind(
        style.id,
        style.slug,
        style.name,
        style.summary,
        style.scope,
        style.projectId,
        // A library style a creator (or Claude with their token) makes is theirs.
        style.scope === "library" ? (v1.actor.creatorId ?? null) : null,
        style.originId,
        style.originVersion,
        v1.actor.id,
        v1.at,
        v1.at,
      ),
    versionInsert(db, style.id, 1, v1),
  ]);
}

/**
 * Version `version` of a style and the style row pointing at it, in one batch. Two simultaneous
 * saves both insert the same version number; the UNIQUE (style_id, version) constraint rolls
 * the loser's batch back and the error reaches the caller.
 */
export async function insertStyleVersion(
  db: D1Database,
  style: { id: string; name: string; summary: string; version: number },
  save: StyleVersionSave,
): Promise<void> {
  await batch(db, [
    versionInsert(db, style.id, style.version, save),
    db
      .prepare("UPDATE styles SET name = ?, summary = ?, current_version = ?, updated_at = ? WHERE id = ?")
      .bind(style.name, style.summary, style.version, save.at, style.id),
  ]);
}

export const archiveStyleRow = (db: D1Database, id: string, at: string) => run(db, "UPDATE styles SET archived_at = ? WHERE id = ?", at, id);

/** The slugs of every library style, archived ones too (the starter library skips what was ever installed). */
export const listLibrarySlugsEver = (db: D1Database) => all<{ slug: string }>(db, "SELECT slug FROM styles WHERE scope = 'library'");
