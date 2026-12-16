// Searching the sound library: turning words into a full-text query (with synonyms), and
// ranking candidates by how well each answers every query word. Used by the dashboard's search,
// the browse list's `q` and the `search_sounds` tool.
import type { SoundKind, SoundSearchSort, SoundView } from "../../../../shared/contracts/sounds";
import { parseJson } from "../../platform/db";
import type { Env } from "../../platform/env";
import { LIBRARY_ORDER, SEARCH_ORDERS, type SoundSearchFilter, listFilteredSoundRows, listSoundCandidates } from "./search.repo";
import type { SoundRow } from "./sounds.repo";

// Words that mean the same thing when looking for a sound. A query word also
// matches every word in its group, at a lower score than an exact hit.
const SYNONYMS: string[][] = [
  ["whoosh", "swoosh", "swish", "sweep", "transition", "wipe", "pass"],
  ["impact", "hit", "boom", "thud", "slam", "punch", "bang", "smash"],
  ["gun", "gunshot", "shot", "rifle", "pistol", "weapon", "firearm"],
  ["money", "cash", "coin", "register", "payment", "price", "cha", "ching", "kaching"],
  ["laugh", "laughter", "giggle", "chuckle", "laughing"],
  ["typewriter", "typing", "keyboard", "keystroke", "type"],
  ["error", "buzz", "buzzer", "denied", "alarm"],
  ["heartbeat", "heart", "pulse"],
  ["glass", "shatter", "break", "smash", "crack"],
  ["footstep", "step", "walk", "walking", "foot"],
  ["scream", "shout", "yell", "cry"],
  ["car", "vehicle", "engine", "drive", "traffic"],
  ["fire", "flame", "burn", "crackle"],
  ["pop", "click", "tick", "tap", "snap", "blip"],
  ["ui", "interface", "button", "notification", "phone", "app", "counter"],
  ["ambience", "ambient", "atmosphere", "background", "bed", "room", "drone", "environment"],
  ["chime", "ding", "bell", "sparkle", "shimmer", "twinkle", "accent", "reveal"],
  ["funny", "comedy", "cartoon", "silly", "goofy", "joke"],
  ["riser", "rise", "build", "tension", "suspense", "swell"],
  ["win", "success", "victory", "fanfare", "positive", "correct"],
  ["sad", "fail", "lose", "wrong", "negative", "disappointment", "womp"],
  ["animal", "cat", "dog", "creature", "pet"],
  ["crowd", "audience", "people", "cheer", "applause", "boo"],
  ["water", "sea", "ocean", "underwater", "wave", "splash"],
  ["wind", "air", "airy", "breeze"],
  ["paper", "page", "sheet"],
  ["calm", "soft", "gentle", "quiet", "relaxed"],
  ["dark", "mysterious", "mystery", "eerie", "deep"],
  ["upbeat", "happy", "bright", "playful", "energetic", "light"],
  ["arabic", "oriental", "egyptian", "oud", "middle", "eastern"],
  ["vintage", "old", "retro", "classic", "history", "ragtime"],
  ["loop", "looping", "seamless", "bed"],
];
const stem = (w: string) =>
  w.length > 4 && /(s|x|ch|sh)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w;
export const wordsOf = (t: string) =>
  t
    .toLowerCase()
    .split(/[^a-z0-9؀-ۿ]+/)
    .filter((w) => w.length > 1)
    .map(stem);
const SYN = new Map<string, Set<string>>();
for (const group of SYNONYMS) for (const w of group.map(stem)) SYN.set(w, new Set([...(SYN.get(w) ?? []), ...group.map(stem)]));

// FTS5 query from search words: each word as a prefix, plus its synonyms. `all` joins the words with AND.
export function ftsQuery(words: string[], all: boolean): string {
  const safe = [...new Set(words.map((w) => w.replace(/[^a-z0-9؀-ۿ]/g, "")).filter((w) => w.length > 1))].slice(0, 12);
  if (!safe.length) return "";
  const group = (w: string) => {
    const alts = [...new Set([w, ...(SYN.get(w) ?? [])])].slice(0, 10).map((x) => `"${x}"*`);
    return alts.length > 1 ? `(${alts.join(" OR ")})` : alts[0];
  };
  return safe.map(group).join(all ? " AND " : " OR ");
}

/** The text of a sound a search scores (a SoundView has it too). */
export type ScoredSound = Pick<
  SoundView,
  "name" | "slug" | "aliases" | "tags" | "useFor" | "category" | "description" | "notes" | "source" | "credit" | "library"
>;

/** The text a search scores a sound on, read from its row (tags and aliases parsed as the view parses them). */
const searchFieldsOf = (r: SoundRow): ScoredSound => ({
  name: r.name,
  slug: r.slug,
  aliases: parseJson<string[]>(r.aliases_json, []),
  tags: parseJson<string[]>(r.tags_json, []),
  useFor: r.use_for ?? "",
  category: r.category,
  description: r.description,
  notes: r.notes,
  source: r.source,
  credit: r.credit,
  library: r.library ?? "",
});

// How well one sound answers a free-text query. Every query word is looked for
// in the name, tags, category, description and notes; a word may also match
// through a synonym or as the start of a longer word.
export function scoreSound(s: ScoredSound, queryWords: string[]): { score: number; matched: string[] } {
  if (!queryWords.length) return { score: 0, matched: [] };
  const fields: [string[], number][] = [
    [wordsOf(`${s.name} ${s.slug} ${s.aliases.join(" ")}`), 6],
    [s.tags.flatMap(wordsOf), 5],
    [wordsOf(s.useFor), 3],
    [wordsOf(s.category), 4],
    [wordsOf(s.description), 2.5],
    [wordsOf(`${s.notes} ${s.source} ${s.credit} ${s.library}`), 1],
  ];
  let score = 0;
  const matched: string[] = [];
  for (const q of queryWords) {
    let best = 0;
    for (const [words, weight] of fields) {
      for (const w of words) {
        let m = 0;
        if (w === q) m = 1;
        else if (Math.min(q.length, w.length) >= 3 && Math.min(q.length, w.length) * 2 >= Math.max(q.length, w.length) && (w.startsWith(q) || q.startsWith(w)))
          m = 0.7;
        else if (SYN.get(q)?.has(w)) m = 0.55;
        if (m * weight > best) best = m * weight;
      }
    }
    if (best > 0) matched.push(q);
    score += best;
  }
  // A sound that answers every word outranks one that answers a single word strongly.
  return { score: score * (0.5 + 0.5 * (matched.length / queryWords.length)), matched };
}

export interface SoundSearch {
  kind?: SoundKind;
  query?: string;
  tagsAny?: string[];
  tagsAll?: string[];
  category?: string;
  minSeconds?: number | null;
  maxSeconds?: number | null;
  loop?: boolean | null;
  source?: string;
  sort?: SoundSearchSort;
  limit?: number;
  includeRisky?: boolean; // brand/trademark or unclear-rights sounds are left out unless asked for
  includeCredit?: boolean; // sounds that need a credit line are left out unless asked for
  // Without a query, count every sound that passes (reads them all). Off: total is a lower bound and `more` says if there are others.
  count?: boolean;
}

/** One search result: the sound's row, its score and which query words it answered. */
export interface SoundHitRow {
  row: SoundRow;
  score: number;
  matched: string[];
}

const HIT_ORDERS: Record<string, (a: SoundHitRow, b: SoundHitRow) => number> = {
  relevance: (a, b) => b.score - a.score || b.row.use_count - a.row.use_count || a.row.name.localeCompare(b.row.name),
  name: (a, b) => a.row.name.localeCompare(b.row.name),
  shortest: (a, b) => (a.row.duration_ms ?? 1e12) - (b.row.duration_ms ?? 1e12),
  longest: (a, b) => (b.row.duration_ms ?? 0) - (a.row.duration_ms ?? 0),
  newest: (a, b) => b.row.created_at.localeCompare(a.row.created_at),
  most_used: (a, b) => b.row.use_count - a.row.use_count || a.row.name.localeCompare(b.row.name),
};

// Search in two steps: the full-text index picks up to 150 candidates that pass the filters (ranked by
// bm25), then each candidate is scored on how well it answers every query word.
export async function searchSounds(env: Env, o: SoundSearch): Promise<{ hits: SoundHitRow[]; total: number; more: boolean }> {
  const norm = (t: string) => t.trim().toLowerCase();
  const filter: SoundSearchFilter = {
    kind: o.kind,
    category: norm(o.category ?? "") || undefined,
    source: norm(o.source ?? "") || undefined,
    loop: o.loop,
    minMs: o.minSeconds != null ? Math.round(o.minSeconds * 1000) : null,
    maxMs: o.maxSeconds != null ? Math.round(o.maxSeconds * 1000) : null,
    excludeRisky: !o.includeRisky,
    excludeCreditRequired: !o.includeCredit,
    tagsAny: (o.tagsAny ?? []).map(norm).filter(Boolean),
    tagsAll: (o.tagsAll ?? []).map(norm).filter(Boolean),
  };
  const queryWords = [...new Set(wordsOf(o.query ?? ""))];
  const match = ftsQuery(queryWords, false);
  const limit = Math.min(Math.max(o.limit ?? 12, 1), 60);
  if (!match) {
    // No words. Uncounted (Claude's searches) the default is library order, so the database reads
    // only this page; the counted API keeps its name order.
    const count = o.count !== false;
    const order = (o.sort && SEARCH_ORDERS[o.sort]) || (count ? SEARCH_ORDERS.name : LIBRARY_ORDER);
    const { rows, total } = await listFilteredSoundRows(env.DB, filter, order, count ? limit : limit + 1, count);
    const page = rows.slice(0, limit);
    const all = total ?? rows.length;
    return { hits: page.map((row) => ({ row, score: 0, matched: [] })), total: all, more: all > page.length };
  }
  const sort = o.sort ?? "relevance";
  const rows = await listSoundCandidates(env.DB, match, filter);
  const hits: SoundHitRow[] = rows.map((row) => ({ row, ...scoreSound(searchFieldsOf(row), queryWords) })).filter((h) => h.score > 0);
  hits.sort(HIT_ORDERS[sort] ?? HIT_ORDERS.relevance);
  return { hits: hits.slice(0, limit), total: hits.length, more: hits.length > limit };
}
