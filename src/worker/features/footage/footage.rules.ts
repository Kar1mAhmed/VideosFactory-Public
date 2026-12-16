// Pure rules of footage jobs: which stills and takes a request makes, the limits, and where the
// footage app lives next to a voice key. Unit-tested in footage.rules.test.ts.
import type { FootageFile } from "../../../../shared/contracts/footage";
import type { ModalAccount } from "../../integrations/modal";
import { parseJson } from "../../platform/db";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import type { FootageJobRow } from "./footage.repo";

interface StillItem {
  name: string;
  prompt: string;
  seed: number;
}

/** How a take moves: calm (steady camera, ambient motion) or action (doors open, hands move, people walk). */
export type TakeMotion = "calm" | "action";

interface TakeSpec {
  name: string;
  still: string;
  prompts: string[];
  seed: number;
  motion: TakeMotion;
}

/** The stills model: flux (FLUX 3 Klein, the default) or zimage (Z-Image Turbo, Dark Dream's approved look). */
export type StillModel = "flux" | "zimage";
export const STILL_MODELS: StillModel[] = ["flux", "zimage"];

export const DEFAULT_SEEDS = [11, 22, 33, 44];
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** A file a job may upload or a session download: <name>.png or <name>.mp4. */
export const FILE = /^[a-z0-9][a-z0-9-]{0,47}\.(png|mp4)$/;
const MAX_PROMPT = 1500;
const MAX_LOOK = 1500;
const MAX_STILLS = 40;
const MAX_TAKES = 6;
const MAX_CLIPS_PER_JOB = 12;
export const MAX_FILE_BYTES = 60 * 1024 * 1024;
/** A job quiet this long is asked about; one quiet this long has failed. */
export const STALE_MS = 25 * 60_000;
export const GIVE_UP_MS = 3 * 3600_000;
/** A draft take: 1 s clips at 8 steps, to check that the motion works. */
export const DRAFT = { frames: 25, steps: 8 };
export const CONTENT_TYPES: Record<string, string> = { png: "image/png", mp4: "video/mp4" };

/** The footage app lives on the same workspace as the voice app named by the Modal key. */
export function footageAccount(a: ModalAccount): ModalAccount {
  if (!a.url.includes("--vf-tts-web"))
    throw fail(400, `The Modal key "${a.name}" does not point at a vf-tts web app, so the footage app cannot be found next to it.`);
  return { ...a, url: a.url.replace("--vf-tts-web", "--vf-footage-web") };
}

const cleanName = (v: unknown, what: string): string => {
  const n = text(v, 60).toLowerCase();
  if (!NAME.test(n)) throw fail(400, `${what} "${n}" must be lowercase letters, digits and hyphens (at most 40).`);
  return n;
};

const cleanPrompt = (v: unknown, what: string, max = MAX_PROMPT): string => {
  const p = text(v, max + 1);
  if (!p) throw fail(400, `${what} is empty.`);
  if (p.length > max) throw fail(413, `${what} is longer than ${max} characters.`);
  return p;
};

/** Stills to make: every shot at every seed, named <shot>-s<seed>.png, prompt = shot prompt + look. */
export function stillItems(input: { look?: unknown; shots?: unknown; seeds?: unknown }): StillItem[] {
  const look = cleanPrompt(input.look, "look", MAX_LOOK);
  if (!input.shots || typeof input.shots !== "object" || Array.isArray(input.shots))
    throw fail(400, 'Send shots as {"<shot name>": "<what the still shows>", ...}.');
  const shots = Object.entries(input.shots as Record<string, unknown>);
  if (!shots.length) throw fail(400, "Send at least one shot.");
  const seeds = Array.isArray(input.seeds) && input.seeds.length ? input.seeds.map(Number) : DEFAULT_SEEDS;
  if (seeds.some((s) => !Number.isInteger(s) || s < 0 || s > 2 ** 31)) throw fail(400, "Seeds are whole numbers from 0.");
  if (new Set(seeds).size !== seeds.length) throw fail(400, "Each seed once.");
  const items: StillItem[] = [];
  for (const [rawName, rawPrompt] of shots) {
    const name = cleanName(rawName, "Shot name");
    const prompt = cleanPrompt(rawPrompt, `Shot "${name}"`);
    for (const seed of seeds) items.push({ name: `${name}-s${seed}.png`, prompt: `${prompt} ${look}`, seed });
  }
  if (items.length > MAX_STILLS) throw fail(413, `That is ${items.length} stills; one job makes at most ${MAX_STILLS}. Use fewer shots or seeds.`);
  return items;
}

/** The stills model a request names; flux when it names none. */
export function stillModel(value: unknown): StillModel {
  if (value === undefined || value === null || value === "") return "flux";
  const m = text(value, 20).toLowerCase();
  if (!STILL_MODELS.includes(m as StillModel)) throw fail(400, `model is ${STILL_MODELS.join(" or ")}, not "${m}".`);
  return m as StillModel;
}

/** Takes to animate from a stills job: each starts on one of its stills; prompts get the motion look. */
export function takeSpecs(input: { motion_look?: unknown; takes?: unknown; seed?: unknown }, stills: string[]): TakeSpec[] {
  const look = cleanPrompt(input.motion_look, "motion_look", MAX_LOOK);
  if (!input.takes || typeof input.takes !== "object" || Array.isArray(input.takes))
    throw fail(400, 'Send takes as {"<take name>": {"still": "<shot>-s<seed>.png", "prompts": ["..."]}, ...}.');
  const entries = Object.entries(input.takes as Record<string, unknown>);
  if (!entries.length) throw fail(400, "Send at least one take.");
  if (entries.length > MAX_TAKES) throw fail(413, `At most ${MAX_TAKES} takes per job.`);
  const base = input.seed === undefined ? 7 : Number(input.seed);
  if (!Number.isInteger(base) || base < 0) throw fail(400, "seed is a whole number from 0.");
  const out: TakeSpec[] = [];
  for (const [rawName, raw] of entries) {
    const name = cleanName(rawName, "Take name");
    const t = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const still = text(t.still, 60);
    if (!stills.includes(still)) throw fail(400, `Take "${name}": the stills job has no "${still}". It has: ${stills.join(", ") || "nothing yet"}.`);
    if (!Array.isArray(t.prompts) || !t.prompts.length || t.prompts.length > 3)
      throw fail(400, `Take "${name}" needs 1 to 3 prompts (2 for a continuous take).`);
    const seed = t.seed === undefined ? base : Number(t.seed);
    if (!Number.isInteger(seed) || seed < 0) throw fail(400, `Take "${name}": seed is a whole number from 0.`);
    const motion = t.motion === undefined ? "calm" : text(t.motion, 20).toLowerCase();
    if (motion !== "calm" && motion !== "action") throw fail(400, `Take "${name}": motion is calm or action.`);
    out.push({ name, still, seed, motion, prompts: t.prompts.map((p, i) => `${cleanPrompt(p, `Take "${name}" prompt ${i + 1}`)} ${look}`) });
  }
  const clips = out.reduce((n, t) => n + t.prompts.length, 0);
  if (clips > MAX_CLIPS_PER_JOB) throw fail(413, `That is ${clips} clips; one job makes at most ${MAX_CLIPS_PER_JOB}.`);
  return out;
}

export const jobFiles = (row: FootageJobRow): FootageFile[] => parseJson<FootageFile[]>(row.files_json, []);

/** What to do with a quiet job, from what its Modal account says. */
export type FootageVerdict = { kind: "finish" } | { kind: "fail"; reason: string } | { kind: "wait" };

export function footageVerdict(account: string, answer: { httpStatus: number; status?: string; error?: string }): FootageVerdict {
  if (answer.status === "failed") return { kind: "fail", reason: `The job failed on ${account}: ${answer.error ?? "no reason given"}` };
  if (answer.status === "done") return { kind: "finish" };
  if (answer.httpStatus === 404) return { kind: "fail", reason: `${account} no longer knows this job.` };
  return { kind: "wait" };
}
