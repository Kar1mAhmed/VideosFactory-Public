// Global skills: versioned Markdown rules every project follows. Listing, reading a version,
// creating, saving a new version (with a base version check) and archiving.
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import {
  type SkillRow,
  type SkillWithBodyRow,
  archiveSkillRow,
  listSkillSlugsEver,
  findSkillByIdOrSlug,
  findSkillVersion,
  insertSkill,
  listSkillVersions,
  listSkillsWithBody,
  skillSlugTaken,
  updateSkill,
} from "./skills.repo";
import type { LoadedSkill } from "./skills.types";

export type { LoadedSkill } from "./skills.types";

/** Every skill (or only the enabled ones), with the body of its current version. */
export async function listSkills(env: Env, opts: { enabledOnly?: boolean } = {}): Promise<SkillWithBodyRow[]> {
  return listSkillsWithBody(env.DB, Boolean(opts.enabledOnly));
}

async function getSkillRow(env: Env, idOrSlug: string): Promise<SkillRow> {
  const row = await findSkillByIdOrSlug(env.DB, idOrSlug);
  if (!row) throw fail(404, "That skill does not exist.");
  return row;
}

export async function loadSkill(env: Env, idOrSlug: string, version?: number): Promise<LoadedSkill> {
  const skill = await getSkillRow(env, idOrSlug);
  const v = version ?? skill.current_version;
  const row = await findSkillVersion(env.DB, skill.id, v);
  if (!row) throw fail(404, `Version ${v} of that skill does not exist.`);
  return { skill, version: v, body: row.body, versions: await listSkillVersions(env.DB, skill.id) };
}

/** A new skill at version 1. Not logged: the seed uses it too; addSkill is the logged action. */
export async function createSkill(
  env: Env,
  input: { name: string; description: string; body: string; slug?: string; sortOrder?: number },
  actor: Actor,
): Promise<LoadedSkill> {
  const name = input.name.trim().slice(0, 80);
  if (!name) throw fail(400, "Give the skill a name.");
  let slug = input.slug ?? slugify(name, "skill");
  if (await skillSlugTaken(env.DB, slug)) slug = `${slug}-${newId("x").slice(2, 6)}`;
  const id = newId("skl");
  await insertSkill(
    env.DB,
    {
      id,
      versionId: newId("kv"),
      slug,
      name,
      description: input.description.trim().slice(0, 300),
      sortOrder: input.sortOrder ?? 100,
      body: input.body.slice(0, 100_000),
      at: now(),
    },
    actor,
  );
  return loadSkill(env, id);
}

/** A person adds a skill in the dashboard. */
export async function addSkill(env: Env, input: { name: string; description: string; body: string }, actor: Actor): Promise<LoadedSkill> {
  const loaded = await createSkill(env, input, actor);
  await logActivity(env, actor, { action: "created", entityType: "skill", entityId: loaded.skill.id, summary: `Added skill ${loaded.skill.name}` });
  return loaded;
}

/** Save the skill's fields; a changed body becomes a new version, refused when someone saved since `baseVersion`. */
export async function saveSkill(
  env: Env,
  idOrSlug: string,
  input: { name?: string; description?: string; body?: string; isEnabled?: boolean; note?: string; baseVersion?: number },
  actor: Actor,
): Promise<LoadedSkill> {
  const skill = await getSkillRow(env, idOrSlug);
  const current = await loadSkill(env, skill.id);
  const name = (input.name ?? skill.name).trim().slice(0, 80) || skill.name;
  const description = (input.description ?? skill.description).trim().slice(0, 300);
  const enabled = input.isEnabled === undefined ? skill.is_enabled : input.isEnabled ? 1 : 0;
  const bodyChanged = typeof input.body === "string" && input.body !== current.body;
  if (bodyChanged && input.baseVersion !== undefined && input.baseVersion !== skill.current_version) {
    throw fail(409, `Someone saved version ${skill.current_version} while you were editing. Reload to see it, then apply your changes again.`);
  }
  const next = bodyChanged ? skill.current_version + 1 : skill.current_version;
  try {
    const newBody = bodyChanged ? { versionId: newId("kv"), body: (input.body ?? "").slice(0, 100_000), note: input.note ?? "" } : null;
    await updateSkill(env.DB, { id: skill.id, name, description, isEnabled: enabled, version: next, newBody, at: now() }, actor);
  } catch (err) {
    if (String(err).includes("UNIQUE")) throw fail(409, "Someone else saved at the same moment. Reload and try again.");
    throw err;
  }
  const saved = await loadSkill(env, skill.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "skill",
    entityId: saved.skill.id,
    summary: `Saved skill ${saved.skill.name} v${saved.skill.current_version}`,
  });
  return saved;
}

/** save_skill: a new version of the named skill, or a new skill when none is named. */
export async function saveOrCreateSkill(
  env: Env,
  target: string,
  input: { name?: string; description?: string; body: string; note: string },
  actor: Actor,
): Promise<LoadedSkill> {
  if (target) return saveSkill(env, target, input, actor);
  const created = await createSkill(env, { name: text(input.name, 80), description: text(input.description, 300), body: input.body }, actor);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "skill",
    entityId: created.skill.id,
    summary: `Saved skill ${created.skill.name} v${created.skill.current_version}`,
  });
  return created;
}

/** Archive a skill. Its slug is freed (suffixed) so a new skill can take the name. */
export async function archiveSkill(env: Env, idOrSlug: string, actor: Actor): Promise<void> {
  const skill = await getSkillRow(env, idOrSlug);
  await archiveSkillRow(env.DB, skill.id, `${skill.slug}-archived-${newId("x").slice(2, 8)}`, now());
  await logActivity(env, actor, { action: "archived", entityType: "skill", entityId: skill.id, summary: `Removed skill ${skill.name}` });
}

/** The slugs of every skill, archived ones too: something a person removed stays removed. */
export const skillSlugs = async (env: Env): Promise<Set<string>> => new Set((await listSkillSlugsEver(env.DB)).map((r) => r.slug));
