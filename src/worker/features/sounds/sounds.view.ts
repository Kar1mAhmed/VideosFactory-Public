// A sound row as the dashboard and the tools see it (the SoundView type is in shared/contracts).
import type { SoundHit, SoundListResponse, SoundStats, SoundView } from "../../../../shared/contracts/sounds";
import { parseJson } from "../../platform/db";
import type { SoundRow } from "./sounds.repo";

export const soundView = (r: SoundRow): SoundView => ({
  id: r.id,
  slug: r.slug,
  kind: r.kind,
  name: r.name,
  description: r.description,
  category: r.category,
  tags: parseJson<string[]>(r.tags_json, []),
  hasFile: Boolean(r.file_key),
  contentType: r.content_type,
  size: r.size,
  durationMs: r.duration_ms,
  loudnessLufs: r.loudness_lufs,
  isLoop: Boolean(r.is_loop),
  source: r.source,
  sourceUrl: r.source_url,
  license: r.license,
  credit: r.credit,
  notes: r.notes,
  useCount: r.use_count,
  lastUsedAt: r.last_used_at,
  createdByName: r.created_by_name ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  // Columns added after the first library; old rows read back with these defaults.
  useFor: r.use_for ?? "",
  aliases: parseJson<string[]>(r.aliases_json, []),
  library: r.library ?? "",
  peakOffsetMs: r.peak_offset_ms ?? null,
  onsetMs: r.onset_ms ?? null,
  energyLowShare: r.energy_low_share ?? null,
  bpm: r.bpm ?? null,
  risk: r.risk ?? "safe",
  riskNote: r.risk_note ?? "",
  contentId: r.content_id ?? "",
  licenseUrl: r.license_url ?? "",
  licenseVersion: r.license_version ?? "",
  downloadDate: r.download_date ?? "",
  creditRequired: Boolean(r.credit_required),
  redistributable: Boolean(r.redistributable),
  aiTrainingOk: Boolean(r.ai_training_ok),
});

/** GET /api/sounds: one page with the kind's counts, keys in the order the dashboard has always had them. */
export const soundListResponse = (page: { rows: SoundRow[]; total: number } & SoundStats): SoundListResponse => ({
  sounds: page.rows.map(soundView),
  total: page.total,
  counts: page.counts,
  categories: page.categories,
  ready: page.ready,
});

/** A search result as sent: the sound's view with its score and the words it answered. */
export const soundHit = (h: { row: SoundRow; score: number; matched: string[] }): SoundHit => ({ sound: soundView(h.row), score: h.score, matched: h.matched });
