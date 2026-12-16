// Pure rules of the sound library, with no database or storage: which files and keys are
// accepted, and how a sound's fields are read from input. Unit-tested in sounds.rules.test.ts.
import type { SoundKind } from "../../../../shared/contracts/sounds";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";

export const AUDIO_TYPES: Record<string, string> = {
  "audio/mpeg": "mp3",
  "audio/mp3": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
  "audio/wave": "wav",
  "audio/ogg": "ogg",
  "audio/mp4": "m4a",
  "audio/x-m4a": "m4a",
  "audio/m4a": "m4a",
  "audio/aac": "aac",
  "audio/flac": "flac",
};
export const MAX_AUDIO = 30 * 1024 * 1024;
/** A file uploaded to R2: audio/<sha256>.<ext>. */
export const FILE_KEY = /^audio\/[a-f0-9]{64}\.[a-z0-9]{2,5}$/;
/** Library files kept in Google Drive: drive/<Drive file id>.<ext>. */
export const DRIVE_KEY = /^drive\/[A-Za-z0-9_-]{10,200}\.[a-z0-9]{2,5}$/;

export const kindOf = (v: unknown): SoundKind => {
  if (v === "sfx" || v === "music") return v;
  throw fail(400, 'Say what it is: "sfx" for a sound effect or "music" for a music track.');
};

/** Up to 12 distinct lower-cased tags of at most 30 characters; anything but a list reads as none. */
export const tagsOf = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map((t) => text(t, 30).toLowerCase()).filter(Boolean))].slice(0, 12) : []);

/** A number (or numeric string) within [min, max], else null. */
export const numberOrNull = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
};

/**
 * The tag list after an edit from a tool: `tags` replaces the current list, `add` adds to it and
 * `remove` takes off. Tags are lower-cased; duplicates are dropped.
 */
export function mergeTags(currentJson: string, edit: { tags?: unknown; add?: unknown; remove?: unknown }): string[] {
  const clean = (v: unknown) => (Array.isArray(v) ? v.map((t) => text(t, 30).toLowerCase()).filter(Boolean) : []);
  const drop = new Set(clean(edit.remove));
  const base = edit.tags !== undefined ? clean(edit.tags) : (JSON.parse(currentJson || "[]") as string[]);
  return [...new Set([...base, ...clean(edit.add)])].filter((t) => !drop.has(t));
}
