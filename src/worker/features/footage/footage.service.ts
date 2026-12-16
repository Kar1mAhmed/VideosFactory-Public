// Generated footage (stills and moving takes) for any project whose Visuals setting allows it, run as jobs on Modal.
//
// The jobs use the same pool of Modal accounts as the voice jobs: each Modal key on the
// Configuration page names a workspace, and the footage app ("vf-footage") is deployed to
// the same workspaces, reached with the same proxy token. A job goes to a random account
// and fails over to the next. The Modal job uploads each file to R2 through a signed link
// (footage/<job>/<file>) and then reports done or the failure, so nothing stays open.
import type { FootageFile, FootageKind } from "../../../../shared/contracts/footage";
import { VISUALS_LABEL, mayGenerate } from "../../../../shared/domain/visuals";
import { jobStatus, parseModalKey, submitJob } from "../../integrations/modal";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { findProject, getProjectRow, settingsOf } from "../projects";
import { signLink } from "../settings";
import { keysOf } from "../settings";
import {
  type FootageJobRow,
  findFootageJob,
  insertFootageJob,
  listFootageJobRows,
  putFootageFileEntry,
  setFootageFailed,
  setFootageReady,
  setFootageRunning,
} from "./footage.repo";
import {
  CONTENT_TYPES,
  DRAFT,
  FILE,
  GIVE_UP_MS,
  MAX_FILE_BYTES,
  STALE_MS,
  footageAccount,
  type FootageVerdict,
  footageVerdict,
  jobFiles,
  stillItems,
  stillModel,
  takeSpecs,
} from "./footage.rules";

async function getFootageJob(env: Env, id: string): Promise<FootageJobRow> {
  const row = await findFootageJob(env.DB, id);
  if (!row) throw fail(404, "That footage job does not exist.");
  return row;
}

export const listFootageJobs = (env: Env, projectId: string, limit = 20): Promise<FootageJobRow[]> => listFootageJobRows(env.DB, projectId, limit);

/** Signed link for this job: purpose is put, done, fail or get; file adds /<file> to the path. */
export async function footageLink(
  env: Env,
  link: { origin: string; purpose: "put" | "done" | "fail" | "get"; job: string; file?: string; minutes?: number },
): Promise<string> {
  const { origin, purpose, job, file = "", minutes = 120 } = link;
  const url = await signLink(env, { origin, purpose: `footage-${purpose}`, id: job, minutes, path: "footage" });
  return file
    ? url.replace(`/footage/${job}?`, `/footage/${job}/${file}?`)
    : purpose === "done" || purpose === "fail"
      ? url.replace(`/footage/${job}?`, `/footage/${job}/${purpose}?`)
      : url;
}

async function submit(env: Env, row: FootageJobRow, payload: Record<string, unknown>): Promise<FootageJobRow> {
  const accounts = (await keysOf(env, "modal")).map((k) => footageAccount(parseModalKey(k.name, k.value)));
  const taken = await submitJob(accounts, payload);
  if ("errors" in taken) {
    const why = `No Modal account took the job. ${taken.errors.join("; ")}`;
    await failFootage(env, row.id, why);
    throw fail(502, why);
  }
  await setFootageRunning(env.DB, row.id, { callId: taken.callId, account: taken.account.name, startedAt: now() });
  return getFootageJob(env, row.id);
}

/** A stills job: what it makes, what is stored, and the payload. */
function planStills(id: string, input: Record<string, unknown>) {
  const items = stillItems(input);
  const model = stillModel(input.model);
  const stored = { look: input.look, shots: input.shots, seeds: items.map((i) => i.seed).filter((s, i, a) => a.indexOf(s) === i), model };
  const payload: Record<string, unknown> = { job: id, kind: "stills", model, items };
  return { expected: items.length, clips: 0, stored, payload };
}

/** A takes job: each take starts on a still of a stills job of the same project. */
async function planTakes(env: Env, id: string, projectId: string, input: Record<string, unknown>, origin: string) {
  const source = await getFootageJob(env, text(input.stills_job, 60));
  if (source.project_id !== projectId) throw fail(400, "That stills job belongs to another project.");
  if (source.kind !== "stills") throw fail(400, "stills_job must be a stills job.");
  const takes = takeSpecs(
    input,
    jobFiles(source).map((f) => f.name),
  );
  const clips = takes.reduce((n, t) => n + t.prompts.length, 0);
  const draft = input.draft === true;
  const stored = { stills_job: source.id, motion_look: input.motion_look, takes: input.takes, seed: input.seed ?? 7, draft };
  const payload: Record<string, unknown> = {
    job: id,
    kind: "takes",
    ...(draft ? DRAFT : {}),
    takes: await Promise.all(
      takes.map(async (t) => ({ ...t, still: await footageLink(env, { origin, purpose: "get", job: source.id, file: t.still, minutes: 600 }) })),
    ),
  };
  return { expected: clips, clips, stored, payload };
}

/**
 * Start a footage job. Returns the job row at once (status running); files arrive as they are made.
 * stills: {look, shots, seeds?, model?}. takes: {stills_job, motion_look, takes (each with motion?), seed?, draft?}.
 */
async function startFootage(env: Env, job: { kind: FootageKind; input: Record<string, unknown>; origin: string }, actor: Actor): Promise<FootageJobRow> {
  const { kind, input, origin } = job;
  const project = await getProjectRow(env, text(input.project, 80));
  // The project's Visuals setting is how the person wants its pictures made; "code" means no generated footage.
  if (!mayGenerate(settingsOf(project).visuals))
    throw fail(
      409,
      `${project.name} is set to draw its videos in code (Visuals: ${VISUALS_LABEL.code}), so it does not generate footage. Ask a person to change the project's Visuals setting to "${VISUALS_LABEL.generated}" or "${VISUALS_LABEL.mixed}" in the project's settings first.`,
    );
  const accounts = await keysOf(env, "modal");
  if (!accounts.length) throw fail(503, "No Modal account is set up. An admin adds one on Settings, Configuration (service Modal).");
  const id = newId("ftg");
  const plan = kind === "stills" ? planStills(id, input) : await planTakes(env, id, project.id, input, origin);
  const minutes = kind === "stills" ? 120 : 60 + plan.clips * 15;
  plan.payload.upload = {
    put: await footageLink(env, { origin, purpose: "put", job: id, file: "__FILE__", minutes }),
    done: await footageLink(env, { origin, purpose: "done", job: id, minutes }),
    fail: await footageLink(env, { origin, purpose: "fail", job: id, minutes }),
  };
  await insertFootageJob(env.DB, {
    id,
    project_id: project.id,
    kind,
    title: text(input.title, 120),
    input_json: JSON.stringify(plan.stored),
    expected: plan.expected,
    clips: plan.clips,
    created_by: actor.id,
    created_at: now(),
  });
  return submit(env, await getFootageJob(env, id), plan.payload);
}

/** generate_stills and generate_takes: start the job and log it. */
export async function startFootageJob(
  env: Env,
  job: { kind: FootageKind; project: unknown; fields: Record<string, unknown> },
  actor: Actor,
): Promise<FootageJobRow> {
  const { kind } = job;
  const origin = actor.origin;
  // The site address is checked before anything is read: without it no link can be made.
  if (!origin) throw fail(400, "This needs the site address; call it through the VideosFactory MCP server.");
  const project = await findProject(env, job.project);
  const row = await startFootage(env, { kind, input: { ...job.fields, project: project.id }, origin }, actor);
  await logActivity(env, actor, {
    action: "created",
    entityType: "footage",
    entityId: row.id,
    projectId: row.project_id,
    summary: kind === "stills" ? `Started ${row.expected} generated stills` : `Started ${row.expected} generated clips`,
  });
  return row;
}

export const failFootage = async (env: Env, id: string, error: string): Promise<void> => {
  await setFootageFailed(env.DB, id, text(error, 1000), now());
};

/** One file from the Modal job. Replacing a file of the same name is allowed (a retried upload). */
export async function storeFootageFile(env: Env, jobId: string, file: string, request: Request): Promise<FootageFile> {
  if (!FILE.test(file)) throw fail(400, "Bad file name.");
  const row = await getFootageJob(env, jobId);
  if (row.status === "ready") throw fail(409, "This job is finished.");
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > MAX_FILE_BYTES) throw fail(413, "Each file must be between 1 byte and 60 MB.");
  const contentType = CONTENT_TYPES[file.split(".").pop() as string];
  await env.ASSETS_BUCKET.put(`footage/${jobId}/${file}`, bytes, { httpMetadata: { contentType } });
  const entry = { name: file, size: bytes.byteLength, contentType };
  await putFootageFileEntry(env.DB, jobId, entry);
  return entry;
}

/** The Modal job says it is done: ready if every expected file arrived. A late result clears a failure verdict. */
export async function finishFootage(env: Env, jobId: string): Promise<FootageJobRow> {
  const row = await getFootageJob(env, jobId);
  const have = jobFiles(row).length;
  if (have >= row.expected) await setFootageReady(env.DB, jobId, now());
  else await failFootage(env, jobId, `The job ended with ${have} of ${row.expected} files.`);
  return getFootageJob(env, jobId);
}

/** A job that has been quiet for a while: ask its Modal account. Called when someone looks at it. */
async function refreshFootage(env: Env, row: FootageJobRow): Promise<FootageJobRow> {
  if (row.status !== "running" && row.status !== "queued") return row;
  const started = Date.parse(row.started_at ?? row.created_at);
  if (Date.now() - started < STALE_MS) return row;
  const key = (await keysOf(env, "modal")).find((k) => k.name === row.account);
  let verdict = "";
  if (key && row.call_id) {
    let answer: FootageVerdict = { kind: "wait" };
    try {
      answer = footageVerdict(key.name, await jobStatus(footageAccount(parseModalKey(key.name, key.value)), row.call_id));
    } catch {
      // Modal unreachable: decide on age alone below.
    }
    if (answer.kind === "finish") return finishFootage(env, row.id);
    if (answer.kind === "fail") verdict = answer.reason;
  }
  if (!verdict && Date.now() - started > GIVE_UP_MS) verdict = "No result after three hours.";
  if (verdict) await failFootage(env, row.id, verdict);
  return getFootageJob(env, row.id);
}

/** get_footage: wait up to `seconds` (at most 25) for a running job, checking every 4 seconds. */
export async function waitForFootage(env: Env, id: string, seconds: number): Promise<FootageJobRow> {
  const until = Date.now() + Math.min(Math.max(seconds || 0, 0), 25) * 1000;
  let row = await refreshFootage(env, await getFootageJob(env, id));
  while ((row.status === "queued" || row.status === "running") && Date.now() < until) {
    await new Promise((r) => setTimeout(r, 4000));
    row = await refreshFootage(env, await getFootageJob(env, id));
  }
  return row;
}
