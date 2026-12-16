// The project changes Claude makes while setting a project up with a person: naming the owner
// by name, saving a partial update with a note, and gathering what the project document reports
// (style, key, counts). Editing the instructions is in instructions.service.ts.
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { listActiveUsers } from "../auth";
import { resolveKey } from "../settings";
import { type StyleRow, getStyleRow } from "../styles";
import { type ProjectRow, countProjectHistory } from "./projects.repo";
import { findProject, updateProject } from "./projects.service";

/** An active team member named by id, exact name or part of the name; null when nothing is named. */
export async function findOwner(env: Env, ref: unknown): Promise<string | null> {
  const key = text(ref, 120);
  if (!key) return null;
  const results = await listActiveUsers(env);
  const hits = results.filter((u) => u.id === key || u.name.toLowerCase() === key.toLowerCase());
  const loose = hits.length ? hits : results.filter((u) => u.name.toLowerCase().includes(key.toLowerCase()));
  if (loose.length === 1) return loose[0].id;
  throw fail(400, `${loose.length ? "More than one person matches" : "No active team member matches"} "${key}". Team: ${results.map((u) => `${u.name} (\`${u.id}\`)`).join(", ")}.`);
}

/**
 * Only what is passed changes; branding files are left alone (they change only through
 * add_branding_file and remove_branding_file); `owner` is a name or id, "" unassigns.
 * Logged when something changed.
 */
export async function patchProject(
  env: Env,
  input: { project: unknown; name?: unknown; description?: unknown; language?: unknown; status?: unknown; settings?: unknown; customInstructions?: unknown; branding?: unknown; owner?: unknown; note?: unknown },
  actor: Actor,
): Promise<{ row: ProjectRow; changed: boolean }> {
  const before = await findProject(env, input.project);
  const branding = input.branding && typeof input.branding === "object" ? { ...input.branding, files: undefined } : undefined;
  const changes: Record<string, unknown> = {
    name: input.name,
    description: input.description,
    language: input.language,
    status: input.status,
    settings: input.settings,
    customInstructions: input.customInstructions,
    branding,
  };
  if (typeof input.owner === "string") changes.ownerId = input.owner.trim() ? await findOwner(env, input.owner) : null;
  const row = await updateProject(env, { id: before.id, changes, note: text(input.note, 300) }, actor);
  if (row.updated_at === before.updated_at) return { row, changed: false };
  await logActivity(env, actor, { action: "saved", entityType: "project", entityId: row.id, projectId: row.id, summary: `Updated project ${row.name}${input.note ? `: ${text(input.note, 160)}` : ""}` });
  return { row, changed: true };
}

export interface ProjectFacts {
  style: StyleRow | null;
  key: { name: string; why: string } | null;
  videos: { status: string; n: number }[];
  voiceovers: number;
  history: number;
}

/**
 * What the project document reports besides the row: its style, the ElevenLabs key it would use,
 * what has been made (counted by media, so the caller passes it) and how many changes are recorded.
 */
export async function projectFacts(env: Env, row: ProjectRow, made: Pick<ProjectFacts, "videos" | "voiceovers">): Promise<ProjectFacts> {
  const key = await resolveKey(env, "elevenlabs", { projectSettingsJson: row.settings_json }).catch(() => null);
  const [style, history] = await Promise.all([row.style_id ? getStyleRow(env, row.style_id).catch(() => null) : null, countProjectHistory(env.DB, row.id)]);
  // Only the key's name and why it was chosen leave here, never its value.
  return { style, key: key ? { name: key.name, why: key.why } : null, videos: made.videos, voiceovers: made.voiceovers, history };
}
