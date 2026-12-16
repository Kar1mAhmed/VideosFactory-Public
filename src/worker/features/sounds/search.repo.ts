// SQL of reading the sound library as lists: a page at a time, ranked search candidates through
// the full-text index, and the vocabulary counts (categories, tags, sources). Rows in, rows out.
import type { SoundKind } from "../../../../shared/contracts/sounds";
import { all, first } from "../../platform/db";
import { SOUND_SELECT, type SoundRow } from "./sounds.repo";

// A WHERE clause built from fixed fragments; values always go in as bindings.
class Where {
  parts: string[] = ["s.archived_at IS NULL"];
  binds: unknown[] = [];
  add(sql: string, ...binds: unknown[]) {
    this.parts.push(sql);
    this.binds.push(...binds);
    return this;
  }
  sql() {
    return this.parts.join(" AND ");
  }
}

// ---- browsing a page at a time ----

interface SoundPageFilter {
  kind?: SoundKind;
  withFileOnly?: boolean;
  category?: string; // lower-cased
  ftsMatch?: string; // an FTS5 query, every word required
  order: string; // one of PAGE_ORDERS
  limit: number;
  offset: number;
  countRows: boolean; // false when the caller already knows the total (a whole kind, from the cached stats)
}

export const PAGE_ORDERS: Record<string, string> = {
  // Uncategorised last. Written as `s.category = ''` so it matches idx_sounds_browse (migration 0029):
  // a page then reads only its own rows instead of sorting the whole library.
  group: "s.kind, s.category = '', s.category, s.name",
  name: "s.name",
  used: "s.use_count DESC, s.name",
  new: "s.created_at DESC",
  length: "s.duration_ms IS NULL, s.duration_ms, s.name",
};

/** One page of live sounds and how many pass the filter in all (null when not counted). */
export async function pageSoundRows(db: D1Database, f: SoundPageFilter): Promise<{ rows: SoundRow[]; total: number | null }> {
  const where = new Where();
  if (f.kind) where.add("s.kind = ?", f.kind);
  if (f.withFileOnly) where.add("s.file_key IS NOT NULL");
  if (f.category) where.add("lower(s.category) = ?", f.category);
  if (f.ftsMatch) where.add("s.rowid IN (SELECT rowid FROM sounds_fts WHERE sounds_fts MATCH ?)", f.ftsMatch);
  const [rows, count] = await Promise.all([
    all<SoundRow>(db, `${SOUND_SELECT} WHERE ${where.sql()} ORDER BY ${f.order} LIMIT ${f.limit} OFFSET ${f.offset}`, ...where.binds),
    f.countRows ? first<{ n: number }>(db, `SELECT count(*) AS n FROM sounds s WHERE ${where.sql()}`, ...where.binds) : null,
  ]);
  return { rows, total: count?.n ?? null };
}

// ---- the browse counts (every kind's whole table); the service caches them in settings ----

export const countLiveSoundsByKind = (db: D1Database) =>
  all<{ k: SoundKind; n: number }>(db, "SELECT kind AS k, count(*) AS n FROM sounds WHERE archived_at IS NULL GROUP BY kind");

export const countLiveSoundCategories = (db: D1Database, kind: SoundKind) =>
  all<{ k: string; n: number }>(
    db,
    "SELECT category AS k, count(*) AS n FROM sounds WHERE archived_at IS NULL AND kind = ? AND category <> '' GROUP BY category ORDER BY category",
    kind,
  );

export const sumReadySounds = (db: D1Database, kind: SoundKind) =>
  first<{ n: number; ms: number; bytes: number }>(
    db,
    "SELECT count(*) AS n, COALESCE(sum(duration_ms), 0) AS ms, COALESCE(sum(size), 0) AS bytes FROM sounds WHERE archived_at IS NULL AND kind = ? AND file_key IS NOT NULL",
    kind,
  );

// ---- ranked search ----

export interface SoundSearchFilter {
  kind?: SoundKind;
  category?: string; // lower-cased
  source?: string; // lower-cased, matched anywhere in the source
  loop?: boolean | null;
  minMs?: number | null;
  maxMs?: number | null;
  excludeRisky: boolean;
  excludeCreditRequired: boolean;
  tagsAny: string[]; // lower-cased
  tagsAll: string[]; // lower-cased
}

export const SEARCH_ORDERS: Record<string, string> = {
  name: "s.name",
  shortest: "s.duration_ms IS NULL, s.duration_ms",
  longest: "s.duration_ms DESC",
  newest: "s.created_at DESC",
  most_used: "s.use_count DESC, s.name",
};

function searchWhere(f: SoundSearchFilter): Where {
  const where = new Where().add("s.file_key IS NOT NULL");
  if (f.kind) where.add("s.kind = ?", f.kind);
  if (f.category) where.add("lower(s.category) = ?", f.category);
  if (f.source) where.add("lower(s.source) LIKE ?", `%${f.source}%`);
  if (f.loop != null) where.add("s.is_loop = ?", f.loop ? 1 : 0);
  if (f.minMs != null) where.add("s.duration_ms >= ?", f.minMs);
  if (f.maxMs != null) where.add("s.duration_ms <= ?", f.maxMs);
  if (f.excludeRisky) where.add("s.risk <> 'risky'");
  if (f.excludeCreditRequired) where.add("s.credit_required = 0");
  if (f.tagsAny.length) where.add(`(${f.tagsAny.map(() => "s.tags_json LIKE ?").join(" OR ")})`, ...f.tagsAny.map((t) => `%"${t}"%`));
  for (const t of f.tagsAll) where.add("s.tags_json LIKE ?", `%"${t}"%`);
  return where;
}

// In library order (rowid), a filter-only search stops reading once it has its page;
// ordering by name or length sorts every row that passes first.
export const LIBRARY_ORDER = "s.rowid";

/**
 * Sounds that pass the filters, in one of SEARCH_ORDERS or LIBRARY_ORDER (no text query), and how many
 * pass in all. Counting reads every row that passes, so `count: false` skips it (total is then null).
 */
export async function listFilteredSoundRows(
  db: D1Database,
  f: SoundSearchFilter,
  order: string,
  limit: number,
  count = true,
): Promise<{ rows: SoundRow[]; total: number | null }> {
  const where = searchWhere(f);
  const [rows, n] = await Promise.all([
    all<SoundRow>(db, `${SOUND_SELECT} WHERE ${where.sql()} ORDER BY ${order} LIMIT ${limit}`, ...where.binds),
    count ? first<{ n: number }>(db, `SELECT count(*) AS n FROM sounds s WHERE ${where.sql()}`, ...where.binds) : null,
  ]);
  return { rows, total: n?.n ?? null };
}

const BM25_WEIGHTS = "6.0, 6.0, 3.0, 5.0, 4.0, 2.5, 1.0";
const BM25 = `bm25(sounds_fts, ${BM25_WEIGHTS})`;
const CANDIDATES = 150;
// The best this many index matches are fetched first; only when the filters leave too few of them
// does the search fall back to ranking every match that passes the filters.
const FIRST_MATCHES = 300;

/** Up to 150 sounds the full-text index finds for `match` that pass the filters, best bm25 first. */
export async function listSoundCandidates(db: D1Database, match: string, f: SoundSearchFilter): Promise<SoundRow[]> {
  const where = searchWhere(f);
  // Step 1: the best matches from the index alone. Joining the filters in here would make SQLite read
  // every matching sound row (thousands for a common word) before it can rank them.
  // `rank MATCH` sets the weights for this query only; ordering by `rank` (not by a bm25() call)
  // lets the index stop after the best rows.
  const ids = await all<{ id: number }>(
    db,
    `SELECT rowid AS id FROM sounds_fts WHERE sounds_fts MATCH ? AND rank MATCH 'bm25(${BM25_WEIGHTS})' ORDER BY rank LIMIT ${FIRST_MATCHES}`,
    match,
  );
  if (!ids.length) return [];
  // Rowids are integers from the index, written into the SQL (D1 allows only 100 bindings).
  const idList = ids.map((r) => Math.trunc(Number(r.id))).join(",");
  const rows = await all<SoundRow & { fts_rowid: number }>(
    db,
    `SELECT s.*, s.rowid AS fts_rowid, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name
       FROM sounds s LEFT JOIN users u ON u.id = s.created_by LEFT JOIN api_tokens t ON t.id = s.created_by
      WHERE s.rowid IN (${idList}) AND ${where.sql()}`,
    ...where.binds,
  );
  if (ids.length === FIRST_MATCHES && rows.length < 40) {
    // Strict filters and a common word: the index's best matches are mostly filtered out.
    return all<SoundRow>(
      db,
      `SELECT s.*, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name
         FROM sounds_fts f JOIN sounds s ON s.rowid = f.rowid
         LEFT JOIN users u ON u.id = s.created_by LEFT JOIN api_tokens t ON t.id = s.created_by
        WHERE sounds_fts MATCH ? AND ${where.sql()}
        ORDER BY ${BM25} LIMIT ${CANDIDATES}`,
      match,
      ...where.binds,
    );
  }
  const rank = new Map(ids.map((r, i) => [r.id, i]));
  rows.sort((a, b) => (rank.get(a.fts_rowid) ?? 0) - (rank.get(b.fts_rowid) ?? 0));
  return rows.slice(0, CANDIDATES).map(({ fts_rowid: _, ...row }) => row as SoundRow);
}

// ---- the vocabulary (counts of categories, tags and sources); the service caches it in settings ----

const LIVE = "archived_at IS NULL AND file_key IS NOT NULL";

export const countReadySounds = (db: D1Database, kind: SoundKind) =>
  first<{ n: number }>(db, `SELECT count(*) AS n FROM sounds WHERE ${LIVE} AND kind = ?`, kind);

export const countReadyLoops = (db: D1Database, kind: SoundKind) =>
  first<{ n: number }>(db, `SELECT count(*) AS n FROM sounds WHERE ${LIVE} AND kind = ? AND is_loop = 1`, kind);

export const countReadyCategories = (db: D1Database, kind: SoundKind) =>
  all<{ k: string; n: number }>(
    db,
    `SELECT category AS k, count(*) AS n FROM sounds WHERE ${LIVE} AND kind = ? AND category <> '' GROUP BY category ORDER BY n DESC, k`,
    kind,
  );

export const countReadyTags = (db: D1Database, kind: SoundKind) =>
  all<{ k: string; n: number }>(
    db,
    "SELECT j.value AS k, count(*) AS n FROM sounds, json_each(sounds.tags_json) j WHERE sounds.archived_at IS NULL AND sounds.file_key IS NOT NULL AND sounds.kind = ? GROUP BY j.value ORDER BY n DESC, k LIMIT 150",
    kind,
  );

export const countReadySources = (db: D1Database) =>
  all<{ k: string; n: number }>(db, `SELECT source AS k, count(*) AS n FROM sounds WHERE ${LIVE} GROUP BY source ORDER BY n DESC`);
