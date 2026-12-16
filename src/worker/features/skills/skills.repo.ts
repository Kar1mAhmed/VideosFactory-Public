// SQL of skills: the skills table and its versions. Rows in, rows out; the rules are in
// skills.service.ts.
import type { SkillVersionEntry } from "../../../../shared/contracts/skills";
import { all, batch, first, run } from "../../platform/db";
import type { Actor } from "../../platform/env";

export interface SkillRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  is_enabled: number;
  sort_order: number;
  current_version: number;
  updated_at: string;
}

export type SkillWithBodyRow = SkillRow & { body: string };

interface SkillVersionBody {
  body: string;
  note: string;
  created_by_name: string;
  created_at: string;
}

/** Every skill at its current version, with the text, in the order sessions read them. */
export const listSkillsWithBody = (db: D1Database, enabledOnly: boolean) =>
  all<SkillWithBodyRow>(
    db,
    `SELECT s.id, s.slug, s.name, s.description, s.is_enabled, s.sort_order, s.current_version, s.updated_at, v.body
       FROM skills s JOIN skill_versions v ON v.skill_id = s.id AND v.version = s.current_version
      WHERE s.archived_at IS NULL ${enabledOnly ? "AND s.is_enabled = 1" : ""}
      ORDER BY s.sort_order ASC, s.name ASC`,
  );

export const findSkillByIdOrSlug = (db: D1Database, idOrSlug: string) =>
  first<SkillRow>(db, "SELECT * FROM skills WHERE archived_at IS NULL AND (id = ?1 OR slug = ?1)", idOrSlug);

export const findSkillVersion = (db: D1Database, skillId: string, version: number) =>
  first<SkillVersionBody>(db, "SELECT body, note, created_by_name, created_at FROM skill_versions WHERE skill_id = ? AND version = ?", skillId, version);

export const listSkillVersions = (db: D1Database, skillId: string) =>
  all<SkillVersionEntry>(
    db,
    "SELECT version, note, created_by_kind, created_by_name, created_at FROM skill_versions WHERE skill_id = ? ORDER BY version DESC LIMIT 50",
    skillId,
  );

/** Any skill, archived ones too, already uses this slug. */
export const skillSlugTaken = async (db: D1Database, slug: string): Promise<boolean> => Boolean(await first(db, "SELECT 1 FROM skills WHERE slug = ?", slug));

const versionInsert = (db: D1Database, skillId: string, v: { id: string; version: number; body: string; note: string; actor: Actor; at: string }) =>
  db
    .prepare(
      "INSERT INTO skill_versions (id, skill_id, version, body, note, created_by, created_by_kind, created_by_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(v.id, skillId, v.version, v.body, v.note.slice(0, 300), v.actor.id, v.actor.kind, v.actor.name, v.at);

/** A new skill and its first version, in one batch. */
export async function insertSkill(
  db: D1Database,
  skill: { id: string; versionId: string; slug: string; name: string; description: string; sortOrder: number; body: string; at: string },
  actor: Actor,
): Promise<void> {
  await batch(db, [
    db
      .prepare(
        "INSERT INTO skills (id, slug, name, description, is_enabled, sort_order, current_version, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, 1, ?, ?)",
      )
      .bind(skill.id, skill.slug, skill.name, skill.description, skill.sortOrder, skill.at, skill.at),
    versionInsert(db, skill.id, { id: skill.versionId, version: 1, body: skill.body, note: "Created", actor, at: skill.at }),
  ]);
}

/**
 * The skill's fields, and a new version of its text when `newBody` is given, in one batch.
 * Two simultaneous saves both insert the same version; the UNIQUE (skill_id, version)
 * constraint rolls the loser back, and the error reaches the caller.
 */
export async function updateSkill(
  db: D1Database,
  skill: {
    id: string;
    name: string;
    description: string;
    isEnabled: number;
    version: number;
    newBody: { versionId: string; body: string; note: string } | null;
    at: string;
  },
  actor: Actor,
): Promise<void> {
  const statements = [
    db
      .prepare("UPDATE skills SET name = ?, description = ?, is_enabled = ?, current_version = ?, updated_at = ? WHERE id = ?")
      .bind(skill.name, skill.description, skill.isEnabled, skill.version, skill.at, skill.id),
  ];
  if (skill.newBody)
    statements.unshift(
      versionInsert(db, skill.id, {
        id: skill.newBody.versionId,
        version: skill.version,
        body: skill.newBody.body,
        note: skill.newBody.note,
        actor,
        at: skill.at,
      }),
    );
  await batch(db, statements);
}

export const archiveSkillRow = (db: D1Database, id: string, slug: string, at: string) =>
  run(db, "UPDATE skills SET archived_at = ?, slug = ? WHERE id = ?", at, slug, id);

/** The slugs of every skill, archived ones too. */
export const listSkillSlugsEver = (db: D1Database) => all<{ slug: string }>(db, "SELECT slug FROM skills");
