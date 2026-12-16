// SQL of the sounds table: one sound (read, add, edit, file, archive, uses), the bulk import and
// its full-text index (sounds_fts), and finding library files by content for source packages.
// Listing, search and the vocabulary counts are in search.repo.ts. Rows in, rows out.
import type { SoundKind, SoundRisk } from "../../../../shared/contracts/sounds";
import { all, first, run } from "../../platform/db";

export interface SoundRow {
  id: string;
  slug: string;
  kind: SoundKind;
  name: string;
  description: string;
  category: string;
  tags_json: string;
  file_key: string | null;
  content_type: string | null;
  size: number;
  duration_ms: number | null;
  loudness_lufs: number | null;
  is_loop: number;
  source: string;
  source_url: string;
  license: string;
  credit: string;
  notes: string;
  use_count: number;
  last_used_at: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  use_for: string;
  aliases_json: string;
  library: string;
  peak_offset_ms: number | null;
  onset_ms: number | null;
  energy_low_share: number | null;
  bpm: number | null;
  risk: SoundRisk;
  risk_note: string;
  content_id: string;
  license_url: string;
  license_version: string;
  download_date: string;
  credit_required: number;
  redistributable: number;
  ai_training_ok: number;
}

export const SOUND_SELECT = `SELECT s.*, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name
  FROM sounds s LEFT JOIN users u ON u.id = s.created_by LEFT JOIN api_tokens t ON t.id = s.created_by`;

// ---- one sound ----

export const findSoundByIdOrSlug = (db: D1Database, idOrSlug: string) =>
  first<SoundRow>(db, `${SOUND_SELECT} WHERE s.archived_at IS NULL AND (s.id = ?1 OR s.slug = ?1)`, idOrSlug);

export const soundSlugTaken = async (db: D1Database, slug: string) => Boolean(await first(db, "SELECT 1 FROM sounds WHERE slug = ?", slug));

interface NewSound {
  id: string;
  slug: string;
  kind: SoundKind;
  name: string;
  description: string;
  category: string;
  tags_json: string;
  file_key: string | null;
  content_type: string | null;
  size: number;
  duration_ms: number | null;
  loudness_lufs: number | null;
  is_loop: number;
  source: string;
  source_url: string;
  license: string;
  credit: string;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export const insertSound = (db: D1Database, s: NewSound) =>
  run(
    db,
    `INSERT INTO sounds (id, slug, kind, name, description, category, tags_json, file_key, content_type, size, duration_ms, loudness_lufs, is_loop, source, source_url, license, credit, notes, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    s.id,
    s.slug,
    s.kind,
    s.name,
    s.description,
    s.category,
    s.tags_json,
    s.file_key,
    s.content_type,
    s.size,
    s.duration_ms,
    s.loudness_lufs,
    s.is_loop,
    s.source,
    s.source_url,
    s.license,
    s.credit,
    s.notes,
    s.created_by,
    s.created_at,
    s.created_at,
  );

type SoundDetails = Pick<
  SoundRow,
  | "kind"
  | "name"
  | "description"
  | "category"
  | "tags_json"
  | "duration_ms"
  | "loudness_lufs"
  | "is_loop"
  | "source"
  | "source_url"
  | "license"
  | "credit"
  | "notes"
>;

export const updateSoundDetails = (db: D1Database, id: string, d: SoundDetails, ts: string) =>
  run(
    db,
    `UPDATE sounds SET kind = ?, name = ?, description = ?, category = ?, tags_json = ?, duration_ms = ?, loudness_lufs = ?, is_loop = ?, source = ?, source_url = ?, license = ?, credit = ?, notes = ?, updated_at = ? WHERE id = ?`,
    d.kind,
    d.name,
    d.description,
    d.category,
    d.tags_json,
    d.duration_ms,
    d.loudness_lufs,
    d.is_loop,
    d.source,
    d.source_url,
    d.license,
    d.credit,
    d.notes,
    ts,
    id,
  );

export const setSoundFile = (db: D1Database, id: string, file: { key: string; contentType: string; size: number }, ts: string) =>
  run(db, "UPDATE sounds SET file_key = ?, content_type = ?, size = ?, updated_at = ? WHERE id = ?", file.key, file.contentType, file.size, ts, id);

/** Archive a sound and free its slug, so a replacement can take the same name. */
export const archiveSoundRow = (db: D1Database, id: string, freedSlug: string, ts: string) =>
  run(db, "UPDATE sounds SET archived_at = ?, slug = ? WHERE id = ?", ts, freedSlug, id);

export const incrementSoundUses = (db: D1Database, ids: string[], ts: string) =>
  run(db, `UPDATE sounds SET use_count = use_count + 1, last_used_at = ? WHERE id IN (${ids.map(() => "?").join(",")})`, ts, ...ids);

// ---- bulk import ----

/** New sounds of an import batch whose slug already belongs to a different sound. */
export const findImportSlugClashes = (db: D1Database, idsAndSlugs: { id: unknown; slug: unknown }[]) =>
  all<{ id: string; slug: string }>(
    db,
    `SELECT j.value ->> 'id' AS id, j.value ->> 'slug' AS slug FROM json_each(?1) j
        WHERE EXISTS (SELECT 1 FROM sounds s WHERE s.slug = j.value ->> 'slug' AND s.id <> j.value ->> 'id')
          AND NOT EXISTS (SELECT 1 FROM sounds s WHERE s.id = j.value ->> 'id')`,
    JSON.stringify(idsAndSlugs),
  );

/**
 * Insert or refresh many sounds in one statement: the rows travel as one JSON value, which keeps
 * under D1's limit of 100 bound values per query. `always` columns are refreshed every time,
 * `unlessEdited` ones only while updated_at still equals created_at.
 */
export function upsertImportedSounds(db: D1Database, columns: readonly string[], always: readonly string[], unlessEdited: readonly string[], rows: unknown[]) {
  const pick = columns.map((c) => `j.value ->> '${c}'`).join(", ");
  const set = [
    ...always.map((c) => `${c} = excluded.${c}`),
    ...unlessEdited.map((c) => `${c} = CASE WHEN sounds.updated_at = sounds.created_at THEN excluded.${c} ELSE sounds.${c} END`),
  ].join(", ");
  return run(
    db,
    `INSERT INTO sounds (${columns.join(", ")}) SELECT ${pick} FROM json_each(?1) j WHERE true
     ON CONFLICT(id) DO UPDATE SET ${set}`,
    JSON.stringify(rows),
  );
}

export const rebuildSoundsFts = (db: D1Database) => run(db, "INSERT INTO sounds_fts (sounds_fts) VALUES ('rebuild')");

export const countAllSounds = (db: D1Database) => first<{ n: number }>(db, "SELECT count(*) AS n FROM sounds");

/** How many of these sound slugs are in the library (not archived). */
export async function countSoundsBySlug(db: D1Database, slugs: string[]): Promise<number> {
  const placeholders = slugs.map(() => "?").join(",");
  const known = await first<{ n: number }>(db, `SELECT COUNT(*) AS n FROM sounds WHERE slug IN (${placeholders}) AND archived_at IS NULL`, ...slugs);
  return known?.n ?? 0;
}

// ---- finding library files by content (source packages point at them) ----

/** Live sounds whose R2 key (audio/<sha256>.<ext>) holds one of these hashes. */
export const listSoundFilesByHash = (db: D1Database, hashes: string[]) =>
  all<{ slug: string; file_key: string }>(
    db,
    `SELECT slug, file_key FROM sounds WHERE archived_at IS NULL AND substr(file_key, 7, 64) IN (${hashes.map(() => "?").join(",")})`,
    ...hashes,
  );

/** Live sounds with a file of one of these sizes, at most 120. */
export const listSoundFilesBySize = (db: D1Database, sizes: number[]) =>
  all<{ slug: string; file_key: string; size: number }>(
    db,
    `SELECT slug, file_key, size FROM sounds WHERE archived_at IS NULL AND file_key IS NOT NULL AND size IN (${sizes.map(() => "?").join(",")}) LIMIT 120`,
    ...sizes,
  );
