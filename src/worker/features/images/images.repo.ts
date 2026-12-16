// SQL of the image library: the images table. Rows in, rows out; the rules are in images.service.ts.
// file_key, content_type and size describe a copy stored in R2 before the library stopped storing
// files; nothing writes them any more.
import type { ImageKind, ImageRights } from "../../../../shared/contracts/images";
import { all, first, run } from "../../platform/db";

export interface ImageRow {
  id: string;
  slug: string;
  kind: ImageKind;
  name: string;
  subject: string;
  description: string;
  tags_json: string;
  file_url: string;
  search_terms: string;
  file_key: string | null;
  content_type: string | null;
  size: number;
  width: number | null;
  height: number | null;
  source: string;
  source_url: string;
  author: string;
  license: string;
  credit: string;
  rights: ImageRights;
  notes: string;
  use_count: number;
  last_used_at: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

/** The columns an insert writes; an update writes all of them but the creator. */
export interface ImageFields {
  kind: ImageKind;
  name: string;
  subject: string;
  description: string;
  tags_json: string;
  file_url: string;
  search_terms: string;
  width: number | null;
  height: number | null;
  source: string;
  source_url: string;
  author: string;
  license: string;
  credit: string;
  rights: ImageRights;
  notes: string;
}

const SELECT = `SELECT i.*, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name
  FROM images i LEFT JOIN users u ON u.id = i.created_by LEFT JOIN api_tokens t ON t.id = i.created_by`;

export const listActiveImages = (db: D1Database) => all<ImageRow>(db, `${SELECT} WHERE i.archived_at IS NULL ORDER BY i.kind, i.subject, i.name`);

export const findImageByIdOrSlug = (db: D1Database, idOrSlug: string) =>
  first<ImageRow>(db, `${SELECT} WHERE i.archived_at IS NULL AND (i.id = ?1 OR i.slug = ?1)`, idOrSlug);

/** Any image, archived ones included, holds this slug. */
export const imageSlugTaken = async (db: D1Database, slug: string) => Boolean(await first(db, "SELECT 1 FROM images WHERE slug = ?", slug));

export const insertImage = (db: D1Database, row: ImageFields & { id: string; slug: string; created_by: string | null; created_at: string }) =>
  run(
    db,
    `INSERT INTO images (id, slug, kind, name, subject, description, tags_json, file_url, search_terms, width, height, source, source_url, author, license, credit, rights, notes, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    row.id,
    row.slug,
    row.kind,
    row.name,
    row.subject,
    row.description,
    row.tags_json,
    row.file_url,
    row.search_terms,
    row.width,
    row.height,
    row.source,
    row.source_url,
    row.author,
    row.license,
    row.credit,
    row.rights,
    row.notes,
    row.created_by,
    row.created_at,
    row.created_at,
  );

export const updateImageDetails = (db: D1Database, id: string, f: ImageFields, updatedAt: string) =>
  run(
    db,
    `UPDATE images SET kind = ?, name = ?, subject = ?, description = ?, tags_json = ?, file_url = ?, search_terms = ?, width = ?, height = ?, source = ?, source_url = ?, author = ?, license = ?, credit = ?, rights = ?, notes = ?, updated_at = ? WHERE id = ?`,
    f.kind,
    f.name,
    f.subject,
    f.description,
    f.tags_json,
    f.file_url,
    f.search_terms,
    f.width,
    f.height,
    f.source,
    f.source_url,
    f.author,
    f.license,
    f.credit,
    f.rights,
    f.notes,
    updatedAt,
    id,
  );

/** Archive, freeing the slug for a new image. */
export const archiveImageRow = (db: D1Database, row: Pick<ImageRow, "id" | "slug">, archivedAt: string) =>
  run(db, "UPDATE images SET archived_at = ?, slug = ? WHERE id = ?", archivedAt, `${row.slug}--${row.id}`, row.id);

export const incrementImageUses = (db: D1Database, ids: string[], usedAt: string) =>
  run(db, `UPDATE images SET use_count = use_count + 1, last_used_at = ? WHERE id IN (${ids.map(() => "?").join(",")})`, usedAt, ...ids);

/** Live images whose stored copy (images/<sha256>.<ext>) has one of these hashes (source packages point at them). */
export const listImageFilesByHash = (db: D1Database, hashes: string[]) =>
  all<{ slug: string; file_key: string }>(
    db,
    `SELECT slug, file_key FROM images WHERE archived_at IS NULL AND substr(file_key, 8, 64) IN (${hashes.map(() => "?").join(",")})`,
    ...hashes,
  );

/** Live images with these slugs (a source package or a component names the library images it used). */
export const listImagesBySlug = (db: D1Database, slugs: string[]) =>
  all<{ slug: string; file_key: string | null }>(
    db,
    `SELECT slug, file_key FROM images WHERE archived_at IS NULL AND slug IN (${slugs.map(() => "?").join(",")})`,
    ...slugs,
  );
