// Bulk import of the sound library from the index on the library PC (tools/soundlib publish), and
// rebuilding the full-text index. Admins only; the routes check the role.
import type { SoundImportResponse, SoundReindexResponse } from "../../../../shared/contracts/sounds";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { countAllSounds, findImportSlugClashes, rebuildSoundsFts, upsertImportedSounds } from "./sounds.repo";
import { AUDIO_TYPES, DRIVE_KEY, FILE_KEY, numberOrNull } from "./sounds.rules";
import { forgetSoundVocabulary } from "./sounds.service";

const IMPORT_BATCH = 100;

const IMPORT_COLS = [
  "id",
  "slug",
  "kind",
  "name",
  "description",
  "category",
  "tags_json",
  "aliases_json",
  "use_for",
  "library",
  "file_key",
  "content_type",
  "size",
  "duration_ms",
  "loudness_lufs",
  "is_loop",
  "source",
  "source_url",
  "license",
  "credit",
  "peak_offset_ms",
  "onset_ms",
  "energy_low_share",
  "bpm",
  "risk",
  "risk_note",
  "content_id",
  "license_url",
  "license_version",
  "download_date",
  "credit_required",
  "redistributable",
  "ai_training_ok",
  "created_by",
  "created_at",
  "updated_at",
] as const;
// Always refreshed from the index: facts measured from the file and the licence record.
const IMPORT_ALWAYS = [
  "file_key",
  "content_type",
  "size",
  "duration_ms",
  "loudness_lufs",
  "is_loop",
  "source",
  "source_url",
  "license",
  "credit",
  "library",
  "peak_offset_ms",
  "onset_ms",
  "energy_low_share",
  "bpm",
  "risk",
  "risk_note",
  "content_id",
  "license_url",
  "license_version",
  "download_date",
  "credit_required",
  "redistributable",
  "ai_training_ok",
] as const;
// Refreshed only while nobody has edited the sound by hand (updated_at still equals created_at).
const IMPORT_UNLESS_EDITED = ["kind", "name", "description", "category", "tags_json", "aliases_json", "use_for"] as const;

type ImportRow = Record<(typeof IMPORT_COLS)[number], string | number | null>;

const IMPORT_ID = /^snd_[a-z0-9][a-z0-9-]{2,60}$/;
const listOf = (v: unknown, max: number, len: number) =>
  Array.isArray(v) ? [...new Set(v.map((t) => text(t, len).toLowerCase()).filter(Boolean))].slice(0, max) : [];
const flag = (v: unknown) => (v === true || v === 1 || v === "1" ? 1 : 0);

/** Check and clean one row of the library index. Returns the row, or why it was refused. */
export function cleanImportRow(input: Record<string, unknown>, actorId: string | null, ts: string): ImportRow | string {
  const id = text(input.id, 64);
  if (!IMPORT_ID.test(id)) return "id must look like snd_<letters, digits and dashes>";
  if (input.kind !== "sfx" && input.kind !== "music") return 'kind must be "sfx" or "music"';
  const name = text(input.name, 80);
  if (!name) return "name is empty";
  const fileKey = text(input.fileKey, 240);
  if (!FILE_KEY.test(fileKey) && !DRIVE_KEY.test(fileKey)) return "fileKey must be audio/<sha256>.<ext> or drive/<file id>.<ext>";
  const ext = fileKey.split(".").pop() ?? "mp3";
  const contentType = Object.entries(AUDIO_TYPES).find(([, e]) => e === ext)?.[0] ?? "audio/mpeg";
  const risk = input.risk === "attribution" || input.risk === "risky" ? input.risk : "safe";
  const slug = slugify(text(input.slug, 60) || name, "sound").slice(0, 60);
  return {
    id,
    slug,
    kind: input.kind,
    name,
    description: text(input.description, 600),
    category: text(input.category, 40),
    tags_json: JSON.stringify(listOf(input.tags, 16, 30)),
    aliases_json: JSON.stringify(listOf(input.aliases, 8, 60)),
    use_for: text(input.useFor, 300),
    library: text(input.library, 120),
    file_key: fileKey,
    content_type: contentType,
    size: numberOrNull(input.size, 0, 2_000_000_000) ?? 0,
    duration_ms: numberOrNull(input.durationMs, 1, 3_600_000),
    loudness_lufs: numberOrNull(input.loudnessLufs, -80, 0),
    is_loop: flag(input.isLoop),
    source: text(input.source, 80),
    source_url: text(input.sourceUrl, 400),
    license: text(input.license, 120),
    credit: text(input.credit, 200),
    peak_offset_ms: numberOrNull(input.peakOffsetMs, 0, 3_600_000),
    onset_ms: numberOrNull(input.onsetMs, 0, 3_600_000),
    energy_low_share: numberOrNull(input.energyLowShare, 0, 1),
    bpm: numberOrNull(input.bpm, 20, 400),
    risk,
    risk_note: text(input.riskNote, 300),
    content_id: text(input.contentId, 120),
    license_url: text(input.licenseUrl, 400),
    license_version: text(input.licenseVersion, 60),
    download_date: text(input.downloadDate, 20),
    credit_required: flag(input.creditRequired),
    redistributable: flag(input.redistributable),
    ai_training_ok: flag(input.aiTrainingOk),
    created_by: actorId,
    created_at: ts,
    updated_at: ts,
  };
}

/** Clean a batch: the rows to write by id, and those refused (bad, sent twice, or a slug sent twice). */
export function sortImportBatch(
  input: unknown[],
  actorId: string | null,
  ts: string,
): { rows: Map<string, ImportRow>; skipped: { id: string; reason: string }[] } {
  const skipped: { id: string; reason: string }[] = [];
  const rows = new Map<string, ImportRow>();
  const slugs = new Set<string>();
  for (const raw of input) {
    const r = raw && typeof raw === "object" ? cleanImportRow(raw as Record<string, unknown>, actorId, ts) : "not an object";
    if (typeof r === "string") skipped.push({ id: String((raw as { id?: unknown })?.id ?? "?").slice(0, 64), reason: r });
    else if (rows.has(r.id as string)) skipped.push({ id: r.id as string, reason: "sent twice in this batch" });
    else if (slugs.has(r.slug as string)) skipped.push({ id: r.id as string, reason: `slug "${r.slug}" sent twice in this batch` });
    else {
      rows.set(r.id as string, r);
      slugs.add(r.slug as string);
    }
  }
  return { rows, skipped };
}

/**
 * Add or refresh up to IMPORT_BATCH sounds in one statement. Re-running is harmless.
 * A new sound whose slug is already taken by another sound is skipped and reported.
 */
export async function importSounds(env: Env, input: unknown, actor: Actor): Promise<SoundImportResponse> {
  if (!Array.isArray(input) || !input.length) throw fail(400, "Send { rows: [...] } with at least one sound.");
  if (input.length > IMPORT_BATCH) throw fail(413, `Send at most ${IMPORT_BATCH} sounds per request.`);
  const { rows, skipped } = sortImportBatch(input, actor.id, now());
  if (rows.size) {
    // New sounds whose slug belongs to a different sound cannot be inserted.
    const clashes = await findImportSlugClashes(
      env.DB,
      [...rows.values()].map((r) => ({ id: r.id, slug: r.slug })),
    );
    for (const c of clashes) {
      rows.delete(c.id);
      skipped.push({ id: c.id, reason: `slug "${c.slug}" is taken by another sound` });
    }
  }
  if (!rows.size) return { upserted: 0, rowsWritten: 0, skipped };
  const res = await upsertImportedSounds(env.DB, IMPORT_COLS, IMPORT_ALWAYS, IMPORT_UNLESS_EDITED, [...rows.values()]);
  await forgetSoundVocabulary(env);
  return { upserted: rows.size, rowsWritten: Number(res.meta?.rows_written ?? 0), skipped };
}

/** Rebuild the full-text index from the sounds table (after a restore, or if search looks wrong). */
export async function reindexSounds(env: Env): Promise<SoundReindexResponse> {
  await rebuildSoundsFts(env.DB);
  await forgetSoundVocabulary(env);
  const n = await countAllSounds(env.DB);
  return { sounds: n?.n ?? 0 };
}
