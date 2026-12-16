// Voiceover takes: a Claude session registers the take that goes into a video (or the voice
// feature makes one on the local models: the job columns below) and uploads the audio through
// a signed link.
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { assertProducible, linkProduction } from "../scripts";
import { attachFile } from "./media.files";
import { archiveMediaRow } from "./media.repo";
import {
  type VoiceoverRow,
  countProjectVoiceovers,
  findVoiceoverById,
  insertVoiceover,
  listVoiceoverFilesForMatch,
  listVoiceoverRows,
  markVoiceoverJobReady,
  setVoiceoverJobFailed,
  setVoiceoverJobRunning,
  setVoiceoverQueued,
  setVoiceoverVideo,
  setVoiceoverWords,
  updateVoiceoverDetails,
} from "./voiceovers.repo";
import { longText, num } from "./media.rules";

export const listVoiceovers = (env: Env, projectId?: string, projectIds?: string[]): Promise<VoiceoverRow[]> =>
  listVoiceoverRows(env.DB, projectId, projectIds);

export async function getVoiceoverRow(env: Env, id: string): Promise<VoiceoverRow> {
  const row = await findVoiceoverById(env.DB, id);
  if (!row) throw fail(404, `No voiceover with the id "${id}".`);
  return row;
}

export async function createVoiceover(env: Env, input: Record<string, unknown>, actor: Actor): Promise<VoiceoverRow> {
  const project = await getProjectRow(env, text(input.project, 80));
  const title = text(input.title, 120);
  if (!title) throw fail(400, "Give the voiceover a title.");
  const script = longText(input.script);
  if (!script) throw fail(400, "Include the script that was sent to the voice, with its tags.");
  const settings = parseJson<Record<string, unknown>>(project.settings_json, {});
  const scriptId = text(input.scriptId, 60) || null;
  if (scriptId) await assertProducible(env, scriptId);
  const id = newId("vo");
  await insertVoiceover(env.DB, {
    id,
    project_id: project.id,
    video_id: text(input.video, 40) || null,
    script_id: scriptId,
    title,
    script,
    language: text(input.language, 20) || project.language,
    voice_id: text(input.voiceId, 80) || (typeof settings.voiceId === "string" ? settings.voiceId : ""),
    voice_name: text(input.voiceName, 120) || (typeof settings.voiceName === "string" ? settings.voiceName : ""),
    model: text(input.model, 60) || (typeof settings.voiceModel === "string" ? settings.voiceModel : ""),
    settings_json: JSON.stringify(input.settings && typeof input.settings === "object" ? input.settings : {}).slice(0, 2000),
    duration_ms: num(input.durationMs, 1, 3_600_000),
    notes: text(input.notes, 1000),
    created_by: actor.id,
    created_at: now(),
  });
  if (scriptId) await linkProduction(env, { scriptId, kind: "voiceover", mediaId: id, projectId: project.id });
  return getVoiceoverRow(env, id);
}

/** add_voiceover: register a finished take and log it. */
export async function registerVoiceover(env: Env, input: Record<string, unknown>, actor: Actor): Promise<VoiceoverRow> {
  const row = await createVoiceover(env, input, actor);
  await logActivity(env, actor, {
    action: "created",
    entityType: "voiceover",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Recorded the voiceover ${row.title}`,
  });
  return row;
}

export async function updateVoiceover(env: Env, id: string, input: Record<string, unknown>): Promise<VoiceoverRow> {
  const row = await getVoiceoverRow(env, id);
  const title = input.title !== undefined ? text(input.title, 120) : row.title;
  if (!title) throw fail(400, "Give the voiceover a title.");
  await updateVoiceoverDetails(env.DB, row.id, title, input.notes !== undefined ? text(input.notes, 1000) : row.notes);
  return getVoiceoverRow(env, id);
}

export async function removeVoiceover(env: Env, id: string, actor: Actor): Promise<void> {
  const row = await getVoiceoverRow(env, id);
  if (!(await archiveMediaRow(env.DB, "voiceovers", row.id, now()))) throw fail(404, "Nothing with that id.");
  await logActivity(env, actor, {
    action: "removed",
    entityType: "voiceover",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the voiceover ${row.title}`,
  });
}

/** The audio through a voiceover's signed upload link; a voice job's take is then done. */
export async function uploadVoiceoverFile(env: Env, id: string, request: Request): Promise<{ size: number }> {
  const saved = await attachFile(env, "voiceovers", await getVoiceoverRow(env, id), request);
  await markJobReady(env, id);
  return saved;
}

// ---- voice jobs: a voiceover made on the local models (the voice feature runs the job) ----

/** After the MP3 of a voice job arrived: the job is done. A late result also clears an earlier failure verdict. */
export const markJobReady = async (env: Env, id: string): Promise<void> => {
  await markVoiceoverJobReady(env.DB, id);
};

/** The voiceover is made on the local models and waits for a free account. */
export const markJobQueued = async (env: Env, id: string): Promise<void> => void (await setVoiceoverQueued(env.DB, id));

/** A Modal account took the job (only a queued job moves to running). */
export const markJobRunning = async (env: Env, id: string, job: { callId: string; account: string; startedAt: string }): Promise<void> =>
  void (await setVoiceoverJobRunning(env.DB, id, job));

/** The job failed with `error` (only a queued or running job). */
export const markJobFailed = async (env: Env, id: string, error: string): Promise<void> => void (await setVoiceoverJobFailed(env.DB, id, error));

/** The word timings file of a take, and its length when the timings give one. */
export const setWordTimings = async (env: Env, id: string, words: { key: string; durationMs: number | null }): Promise<void> =>
  void (await setVoiceoverWords(env.DB, id, words.key, words.durationMs));

/** Marks a voiceover as used by a video. */
export const linkVoiceoverToVideo = async (env: Env, voiceoverId: string, videoId: string): Promise<void> =>
  void (await setVoiceoverVideo(env.DB, voiceoverId, videoId));

/** How many live voiceovers the project has. */
export const countVoiceovers = (env: Env, projectId: string): Promise<number> => countProjectVoiceovers(env.DB, projectId);

/** The project's voiceovers with a file, the one named first, then the newest (at most 25): what a package's audio is matched against. */
export const listVoiceoverFiles = (env: Env, q: { voiceoverId: string; projectId: string }): Promise<{ id: string; file_key: string }[]> =>
  listVoiceoverFilesForMatch(env.DB, q.voiceoverId, q.projectId);
