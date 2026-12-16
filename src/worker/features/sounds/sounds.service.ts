// The sound library: sound effects and music that every project may use. Browsing a page at a
// time, the counts, the cached vocabulary, and adding, editing, using and removing a sound.
// Search is in search.service.ts, files in sounds.files.ts, the bulk import in import.service.ts.
import type { SoundKind, SoundListSort, SoundStats } from "../../../../shared/contracts/sounds";
import { randomToken } from "../../platform/crypto";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getSetting, putSetting, removeSetting, signLink } from "../settings";
import { ftsQuery, wordsOf } from "./search.service";
import {
  PAGE_ORDERS,
  countLiveSoundCategories,
  countLiveSoundsByKind,
  countReadyCategories,
  countReadyLoops,
  countReadySounds,
  countReadySources,
  countReadyTags,
  pageSoundRows,
  sumReadySounds,
} from "./search.repo";
import {
  type SoundRow,
  archiveSoundRow,
  countSoundsBySlug,
  findSoundByIdOrSlug,
  incrementSoundUses,
  insertSound,
  listSoundFilesByHash,
  listSoundFilesBySize,
  soundSlugTaken,
  updateSoundDetails,
} from "./sounds.repo";
import { FILE_KEY, kindOf, mergeTags, numberOrNull, tagsOf } from "./sounds.rules";

/** One page of the library: the rows and how many match in all. */
export interface SoundPage {
  rows: SoundRow[];
  total: number;
}

interface SoundListFilter {
  kind?: SoundKind;
  query?: string;
  category?: string;
  withFileOnly?: boolean;
  sort?: SoundListSort;
  limit?: number;
  offset?: number;
  // False: skip counting every match (it reads them all); total is then a lower bound, one past the page when more follow.
  count?: boolean;
}

// Browse the library a page at a time. With tens of thousands of rows this pages in SQL; `query` uses the full-text index.
// `knownTotal` is the caller's count of the whole kind: given, and with no other filter, the page skips its own count.
export async function pageSounds(env: Env, filter: SoundListFilter = {}, knownTotal?: number): Promise<SoundPage> {
  const category = filter.category?.trim() ? filter.category.trim().toLowerCase() : undefined;
  const ftsMatch = ftsQuery(wordsOf(filter.query ?? ""), true) || undefined;
  const wholeKind = knownTotal !== undefined && filter.kind !== undefined && !filter.withFileOnly && !category && !ftsMatch;
  const limit = Math.min(Math.max(filter.limit ?? 5000, 1), 5000);
  const offset = Math.max(filter.offset ?? 0, 0);
  if (filter.count === false) {
    const { rows } = await pageSoundRows(env.DB, {
      kind: filter.kind,
      withFileOnly: filter.withFileOnly,
      category,
      ftsMatch,
      order: PAGE_ORDERS[filter.sort ?? "group"] ?? PAGE_ORDERS.group,
      limit: limit + 1,
      offset,
      countRows: false,
    });
    return { rows: rows.slice(0, limit), total: offset + rows.length };
  }
  const { rows, total } = await pageSoundRows(env.DB, {
    kind: filter.kind,
    withFileOnly: filter.withFileOnly,
    category,
    ftsMatch,
    order: PAGE_ORDERS[filter.sort ?? "group"] ?? PAGE_ORDERS.group,
    limit,
    offset,
    countRows: !wholeKind,
  });
  return { rows, total: wholeKind ? knownTotal : (total ?? rows.length) };
}

// ---- the browse counts ----
// Sounds per kind, and per kind its categories, total length and storage. Counting means reading every
// row of the library (D1 bills each one), and the dashboard asks on every page, so both kinds are
// counted once, kept in `settings`, and dropped with the vocabulary whenever a sound changes.

type BrowseStats = Record<SoundKind, SoundStats>;
const BROWSE_STATS_KEY = "sound_browse_stats_cache";

async function countBrowseStats(db: D1Database): Promise<BrowseStats> {
  const kinds: SoundKind[] = ["sfx", "music"];
  const [byKind, ...parts] = await Promise.all([
    countLiveSoundsByKind(db),
    ...kinds.map((k) => Promise.all([countLiveSoundCategories(db, k), sumReadySounds(db, k)])),
  ]);
  const counts = { sfx: 0, music: 0 };
  for (const r of byKind) counts[r.k] = r.n;
  const statsOf = ([cats, sums]: (typeof parts)[number]): SoundStats => ({
    counts,
    categories: cats.map((r) => [r.k, r.n] as [string, number]),
    ready: { count: sums?.n ?? 0, durationMs: sums?.ms ?? 0, size: sums?.bytes ?? 0 },
  });
  return { sfx: statsOf(parts[0]), music: statsOf(parts[1]) };
}

async function soundStats(env: Env, kind: SoundKind): Promise<SoundStats> {
  const cached = await getSetting(env, BROWSE_STATS_KEY);
  const parsed = cached !== null ? parseJson<BrowseStats | null>(cached, null) : null;
  if (parsed?.[kind]) return parsed[kind];
  const fresh = await countBrowseStats(env.DB);
  await putSetting(env, BROWSE_STATS_KEY, JSON.stringify(fresh), null);
  return fresh[kind];
}

/** GET /api/sounds: one page of one kind, with that kind's counts. */
export async function browseSounds(env: Env, filter: SoundListFilter & { kind: SoundKind }): Promise<SoundPage & SoundStats> {
  const stats = await soundStats(env, filter.kind);
  const page = await pageSounds(env, filter, stats.counts[filter.kind]);
  return { ...page, ...stats };
}

// ---- the vocabulary ----
// The words the library is described with, so a session knows what it can search for.
// It is printed into every brief, and counting it reads every tag of every sound (about
// 300,000 rows for 10,000 sounds), so the result is kept in `settings`. A change to a sound
// only marks it out of date; it is counted again at most once every VOCABULARY_MAX_AGE_MS,
// so a session that fixes many sound descriptions does not recount the library each time.

interface VocabularyPart {
  count: number;
  categories: [string, number][];
  tags: [string, number][];
  loops: number;
}
interface SoundVocabulary {
  sfx: VocabularyPart;
  music: VocabularyPart;
  sources: [string, number][];
}

// The vocabulary is cached in the settings table (written by the system, so updated_by is NULL).
const VOCABULARY_KEY = "sound_vocabulary_cache";
// When a sound last changed; the cache is out of date when it was counted before this.
const VOCABULARY_CHANGED_KEY = "sound_vocabulary_changed_at";
export const VOCABULARY_MAX_AGE_MS = 12 * 60 * 60 * 1000;

interface CachedVocabulary {
  at: number;
  v: SoundVocabulary;
}

export async function soundVocabulary(env: Env, now = Date.now()): Promise<SoundVocabulary> {
  const [cached, changed] = await Promise.all([getSetting(env, VOCABULARY_KEY), getSetting(env, VOCABULARY_CHANGED_KEY)]);
  const parsed = cached !== null ? parseJson<Partial<CachedVocabulary> | null>(cached, null) : null;
  if (parsed && typeof parsed.at === "number" && parsed.v) {
    const changedAt = changed !== null ? Number(changed) : 0;
    if (!(changedAt > parsed.at) || now - parsed.at < VOCABULARY_MAX_AGE_MS) return parsed.v;
  }
  const fresh = await countVocabulary(env.DB);
  await putSetting(env, VOCABULARY_KEY, JSON.stringify({ at: now, v: fresh } satisfies CachedVocabulary), null);
  return fresh;
}

/**
 * Call whenever a sound is added, changed or removed. The browse counts are dropped (they are
 * cheap to count); the vocabulary is only marked out of date (see soundVocabulary).
 */
export const forgetSoundVocabulary = async (env: Env, now = Date.now()): Promise<void> => {
  await Promise.all([putSetting(env, VOCABULARY_CHANGED_KEY, String(now), null), removeSetting(env, BROWSE_STATS_KEY)]);
};

async function countVocabulary(db: D1Database): Promise<SoundVocabulary> {
  const pairs = (rows: { k: string; n: number }[]) => rows.map((r) => [r.k, r.n] as [string, number]);
  const part = async (kind: SoundKind): Promise<VocabularyPart> => {
    const [count, loops, cats, tags] = await Promise.all([
      countReadySounds(db, kind),
      countReadyLoops(db, kind),
      countReadyCategories(db, kind),
      countReadyTags(db, kind),
    ]);
    return { count: count?.n ?? 0, categories: pairs(cats), tags: pairs(tags), loops: loops?.n ?? 0 };
  };
  const [sfx, music, sources] = await Promise.all([part("sfx"), part("music"), countReadySources(db)]);
  return { sfx, music, sources: pairs(sources) };
}

// ---- one sound ----

export async function getSoundRow(env: Env, idOrSlug: string): Promise<SoundRow> {
  const row = await findSoundByIdOrSlug(env.DB, idOrSlug);
  if (!row) throw fail(404, `No sound called "${idOrSlug}" in the library.`);
  return row;
}

async function freeSlug(env: Env, name: string): Promise<string> {
  const base = slugify(name, "sound");
  for (let n = 1; n < 200; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await soundSlugTaken(env.DB, slug))) return slug;
  }
  return `${base}-${randomToken(4).toLowerCase()}`;
}

/** A new sound row. Its file comes with it (`fileKey` of an upload) or later through its upload link. */
async function createSound(env: Env, input: Record<string, unknown>, actor: Actor): Promise<SoundRow> {
  const kind = kindOf(input.kind);
  const name = text(input.name, 80);
  if (!name) throw fail(400, "Give the sound a name.");
  let fileKey: string | null = null;
  let contentType: string | null = null;
  let size = 0;
  if (input.fileKey) {
    fileKey = text(input.fileKey, 120);
    if (!FILE_KEY.test(fileKey)) throw fail(400, "That is not an uploaded audio file.");
    const head = await env.ASSETS_BUCKET.head(fileKey);
    if (!head) throw fail(400, "That audio file was not uploaded. Upload it again.");
    contentType = head.httpMetadata?.contentType ?? "audio/mpeg";
    size = head.size;
  }
  const id = newId("snd");
  await insertSound(env.DB, {
    id,
    slug: await freeSlug(env, name),
    kind,
    name,
    description: text(input.description, 600),
    category: text(input.category, 40),
    tags_json: JSON.stringify(tagsOf(input.tags)),
    file_key: fileKey,
    content_type: contentType,
    size,
    duration_ms: numberOrNull(input.durationMs, 1, 3_600_000),
    loudness_lufs: numberOrNull(input.loudnessLufs, -80, 0),
    is_loop: input.isLoop ? 1 : 0,
    source: text(input.source, 80),
    source_url: text(input.sourceUrl, 400),
    license: text(input.license, 120),
    credit: text(input.credit, 200),
    notes: text(input.notes, 1000),
    created_by: actor.id,
    created_at: now(),
  });
  await forgetSoundVocabulary(env);
  return getSoundRow(env, id);
}

const kindLabel = (row: SoundRow) => (row.kind === "music" ? "music track" : "sound effect");

/** A sound added in the dashboard, with the file it uploaded first. */
export async function addUploadedSound(env: Env, input: Record<string, unknown>, actor: Actor): Promise<SoundRow> {
  if (!input.fileKey) throw fail(400, "Choose an audio file.");
  const row = await createSound(env, input, actor);
  await logActivity(env, actor, { action: "created", entityType: "sound", entityId: row.id, summary: `Added ${kindLabel(row)} ${row.name}` });
  return row;
}

/** A sound a session registers (add_sound); its file arrives through the upload link. */
export async function registerSound(env: Env, input: Record<string, unknown>, actor: Actor): Promise<SoundRow> {
  const row = await createSound(env, input, actor);
  await logActivity(env, actor, {
    action: "created",
    entityType: "sound",
    entityId: row.id,
    summary: `Added ${kindLabel(row)} ${row.name} to the sound library`,
  });
  return row;
}

/** Change the fields that are in `input`; the others keep their value. */
export async function updateSound(env: Env, idOrSlug: string, input: Record<string, unknown>): Promise<SoundRow> {
  const row = await getSoundRow(env, idOrSlug);
  const has = (k: string) => input[k] !== undefined;
  const name = has("name") ? text(input.name, 80) : row.name;
  if (!name) throw fail(400, "Give the sound a name.");
  await updateSoundDetails(
    env.DB,
    row.id,
    {
      kind: has("kind") ? kindOf(input.kind) : row.kind,
      name,
      description: has("description") ? text(input.description, 600) : row.description,
      category: has("category") ? text(input.category, 40) : row.category,
      tags_json: has("tags") ? JSON.stringify(tagsOf(input.tags)) : row.tags_json,
      duration_ms: has("durationMs") ? numberOrNull(input.durationMs, 1, 3_600_000) : row.duration_ms,
      loudness_lufs: has("loudnessLufs") ? numberOrNull(input.loudnessLufs, -80, 0) : row.loudness_lufs,
      is_loop: has("isLoop") ? (input.isLoop ? 1 : 0) : row.is_loop,
      source: has("source") ? text(input.source, 80) : row.source,
      source_url: has("sourceUrl") ? text(input.sourceUrl, 400) : row.source_url,
      license: has("license") ? text(input.license, 120) : row.license,
      credit: has("credit") ? text(input.credit, 200) : row.credit,
      notes: has("notes") ? text(input.notes, 1000) : row.notes,
    },
    now(),
  );
  await forgetSoundVocabulary(env);
  return getSoundRow(env, row.id);
}

/**
 * A session improves how a sound is described (update_sound). `changes` holds the fields to set;
 * `tags` replaces the tag list, `addTags` and `removeTags` edit it. Logged.
 */
export async function reviseSound(
  env: Env,
  idOrSlug: string,
  changes: Record<string, unknown> & { tags?: unknown; addTags?: unknown; removeTags?: unknown },
  actor: Actor,
): Promise<SoundRow> {
  const row = await getSoundRow(env, idOrSlug);
  const { tags, addTags, removeTags, ...input } = changes;
  if (tags !== undefined || addTags !== undefined || removeTags !== undefined)
    input.tags = mergeTags(row.tags_json, { tags, add: addTags, remove: removeTags });
  if (!Object.keys(input).length) throw fail(400, "Say what to change.");
  const saved = await updateSound(env, row.id, input);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "sound",
    entityId: saved.id,
    summary: `Updated the details of ${saved.name} in the sound library`,
  });
  return saved;
}

/** Take a sound off the library (logged). Its row stays, archived, with its slug freed for a replacement. */
export async function removeSound(env: Env, idOrSlug: string, actor: Actor): Promise<SoundRow> {
  const row = await getSoundRow(env, idOrSlug);
  await archiveSoundRow(env.DB, row.id, `${row.slug}--${row.id}`, now());
  await forgetSoundVocabulary(env);
  await logActivity(env, actor, { action: "removed", entityType: "sound", entityId: row.id, summary: `Removed ${row.name} from the sound library` });
  return row;
}

const markSoundsUsed = (env: Env, ids: string[]) => (ids.length ? incrementSoundUses(env.DB, ids, now()) : Promise.resolve());

/**
 * The sounds a session asked for (get_sounds), in order: each with its row, or null when it is not
 * in the library. A sound with a file counts as one use.
 */
export async function takeSounds(env: Env, wanted: string[]): Promise<{ wanted: string; row: SoundRow | null }[]> {
  const found: { wanted: string; row: SoundRow | null }[] = [];
  for (const w of wanted) found.push({ wanted: w, row: await getSoundRow(env, w).catch(() => null) });
  await markSoundsUsed(
    env,
    found.flatMap((f) => (f.row?.file_key ? [f.row.id] : [])),
  );
  return found;
}

/** A signed link to download ("get") or upload ("put") a sound's file, valid for two hours. */
export const soundLink = (env: Env, origin: string, purpose: "get" | "put", id: string) => signLink(env, { origin: origin, purpose: purpose, id: id });

/** How many of these slugs are sounds in the library (the licence check of a video). */
export const countLibrarySounds = (env: Env, slugs: string[]): Promise<number> => countSoundsBySlug(env.DB, slugs);

// ---- finding library files by content (source packages point at them) ----

/** Live sounds whose stored file (audio/<sha256>.<ext>) has one of these SHA-256 hashes. */
export const findSoundFilesByHash = (env: Env, hashes: string[]): Promise<{ slug: string; file_key: string }[]> => listSoundFilesByHash(env.DB, hashes);

/** Live sounds with a file of one of these sizes, at most 120. */
export const findSoundFilesBySize = (env: Env, sizes: number[]): Promise<{ slug: string; file_key: string; size: number }[]> =>
  listSoundFilesBySize(env.DB, sizes);
