// English and German voiceovers on the local voice models, run as jobs on Modal.
//
// Each Modal account is a key on the Configuration page (service "modal"). A job
// goes to a random account; if that one fails or does not answer, the next one is
// tried. The job itself uploads its results back to us through signed links
// (words.json first, then the MP3), or reports a failure, so nothing has to stay
// open while the voice is generated. Projects set to ElevenLabs (all Arabic ones,
// and English/German ones whose Voice tab says so) keep the ElevenLabs flow.
import { jobStatus, parseModalKey, submitJob } from "../../integrations/modal";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { type VoiceoverRow, createVoiceover, getVoiceoverRow, markJobFailed, markJobQueued, markJobReady, markJobRunning } from "../media";
import { getProjectRow } from "../projects";
import { signLink } from "../settings";
import { keysOf } from "../settings";
import { GIVE_UP_MS, STALE_MS, chooseLocalVoice, cleanSegments, jobVerdict } from "./voice.rules";

const dlLink = async (env: Env, origin: string, purpose: string, id: string, suffix: string) =>
  (await signLink(env, { origin, purpose, id, minutes: 180, path: "voiceovers" })).replace(`/voiceovers/${id}?`, `/voiceovers/${id}${suffix}?`);

/**
 * Start a voiceover on the local voice models. Returns the voiceover row at once
 * (status queued or running); the file and the word timings arrive when the job is done.
 */
export async function generateVoiceover(env: Env, request: { input: Record<string, unknown>; origin: string }, actor: Actor): Promise<VoiceoverRow> {
  const { input, origin } = request;
  const project = await getProjectRow(env, text(input.project, 80));
  const settings = parseJson<Record<string, unknown>>(project.settings_json, {});
  const { language, voice } = chooseLocalVoice(project, settings, { language: text(input.language, 20), voice: text(input.voice, 20) });
  const segments = cleanSegments(input);

  const accounts = (await keysOf(env, "modal")).map((k) => parseModalKey(k.name, k.value));
  if (!accounts.length) throw fail(503, "No Modal account is set up. An admin adds one on Settings, Configuration (service Modal).");

  const row = await createVoiceover(
    env,
    {
      project: project.id,
      title: input.title,
      script: segments.map((s) => s.text).join("\n"),
      language,
      voiceId: voice.id,
      voiceName: voice.label,
      model: `local:${voice.engine}`,
      settings: { segments },
      scriptId: input.scriptId,
      video: input.video,
      notes: input.notes,
    },
    actor,
  );
  await markJobQueued(env, row.id);

  const job = {
    job: row.id,
    voice: voice.id,
    language,
    segments,
    upload: {
      audio: await dlLink(env, origin, "put", row.id, ""),
      words: await dlLink(env, origin, "words", row.id, "/words"),
      fail: await dlLink(env, origin, "fail", row.id, "/fail"),
    },
  };
  const taken = await submitJob(accounts, job);
  if ("errors" in taken) {
    await failJob(env, row.id, `No Modal account took the job. ${taken.errors.join("; ")}`);
    throw fail(502, `No Modal account took the job. ${taken.errors.join("; ")}`);
  }
  await markJobRunning(env, row.id, { callId: taken.callId, account: taken.account.name, startedAt: now() });
  return getVoiceoverRow(env, row.id);
}

/** generate_voiceover: start the job and log it. */
export async function startVoiceover(env: Env, input: Record<string, unknown>, actor: Actor): Promise<VoiceoverRow> {
  const origin = actor.origin;
  if (!origin) throw fail(400, "This needs the site address; call it through the VideosFactory MCP server.");
  const row = await generateVoiceover(env, { input, origin }, actor);
  await logActivity(env, actor, {
    action: "created",
    entityType: "voiceover",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Started voiceover ${row.title} on ${row.voice_name}`,
  });
  return row;
}

export const failJob = async (env: Env, id: string, error: string): Promise<void> => {
  await markJobFailed(env, id, text(error, 1000));
};

/**
 * A job that has been quiet for a while: ask its Modal account what happened.
 * Called when someone looks at the voiceover, so no timer is needed.
 */
async function refreshJob(env: Env, row: VoiceoverRow): Promise<VoiceoverRow> {
  if (row.provider !== "modal" || (row.job_status !== "running" && row.job_status !== "queued")) return row;
  if (row.file_key && row.words_key) {
    await markJobReady(env, row.id);
    return getVoiceoverRow(env, row.id);
  }
  const started = Date.parse(row.job_started_at ?? row.created_at);
  if (Date.now() - started < STALE_MS) return row;
  const key = (await keysOf(env, "modal")).find((k) => k.name === row.job_account);
  let verdict = "";
  if (key && row.job_id) {
    try {
      verdict = jobVerdict(key.name, await jobStatus(parseModalKey(key.name, key.value), row.job_id));
    } catch {
      // Modal unreachable: decide on age alone below.
    }
  }
  if (!verdict && Date.now() - started > GIVE_UP_MS) verdict = "No result after an hour.";
  if (verdict) await failJob(env, row.id, verdict);
  return getVoiceoverRow(env, row.id);
}

/** One voiceover as it stands now: a quiet job is checked first. */
export const currentVoiceover = async (env: Env, id: string): Promise<VoiceoverRow> => refreshJob(env, await getVoiceoverRow(env, id));

/** get_voiceover: wait up to `seconds` (at most 25) for a running job, checking every 3 seconds. */
export async function waitForVoiceover(env: Env, id: string, seconds: number): Promise<VoiceoverRow> {
  const until = Date.now() + Math.min(Math.max(seconds || 0, 0), 25) * 1000;
  let row = await currentVoiceover(env, id);
  while ((row.job_status === "queued" || row.job_status === "running") && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 3000));
    row = await currentVoiceover(env, id);
  }
  return row;
}
