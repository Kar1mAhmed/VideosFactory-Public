// The word timings of a voiceover in R2: the job uploads them as voiceovers/<id>-words.json
// (the voiceover row, owned by media, records the key), and they are served as JSON.
import { parseJson } from "../../platform/db";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { serveWhole } from "../../platform/storage";
import { type VoiceoverRow, getVoiceoverRow, setWordTimings } from "../media";

/** The job uploaded its word timings. */
export async function storeWords(env: Env, id: string, request: Request): Promise<{ words: number }> {
  const row = await getVoiceoverRow(env, id);
  if (row.words_key) throw fail(409, "The word timings for this voiceover are already stored.");
  const raw = await request.text();
  if (raw.length > 2_000_000) throw fail(413, "Word timings over 2 MB.");
  const data = parseJson<{ words?: unknown[]; duration?: number }>(raw, {});
  if (!Array.isArray(data.words)) throw fail(400, 'Send {"words": [[text, start, end], ...]}.');
  const key = `voiceovers/${id}-words.json`;
  await env.ASSETS_BUCKET.put(key, raw, { httpMetadata: { contentType: "application/json" } });
  const ms = typeof data.duration === "number" && data.duration > 0 ? Math.round(data.duration * 1000) : null;
  await setWordTimings(env, id, { key, durationMs: ms });
  return { words: data.words.length };
}

export async function serveWords(env: Env, row: VoiceoverRow, download: boolean): Promise<Response> {
  if (!row.words_key) throw fail(404, "This voiceover has no word timings.");
  return serveWhole(env, row.words_key, "The word timings are missing from storage.", () => ({
    "content-type": "application/json",
    "cache-control": "private, max-age=3600",
    ...(download ? { "content-disposition": `attachment; filename="${row.id}.words.json"` } : {}),
  }));
}
