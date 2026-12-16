// SQL of projects: the projects table and its history, and the few counts of other tables a
// project page and the project document show (scripts waiting, videos and voiceovers made). The
// counts are read-only display figures, read here because those features build on projects and
// not the other way round.
import type { ProjectColor, ProjectStatus } from "../../../../shared/contracts/projects";
import { all, batch, first, run } from "../../platform/db";

export interface ProjectRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  language: string;
  status: ProjectStatus;
  color: ProjectColor;
  style_id: string | null;
  custom_instructions: string;
  settings_json: string;
  branding_json?: string;
  owner_id: string | null;
  owner_name?: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
}

export type ProjectWithStyleRow = ProjectRow & { style_name: string | null; style_version: number | null; tokens_json: string | null; assets_json: string | null };

export interface HistoryRow {
  id: string;
  changed: string;
  note: string;
  actor_kind: string;
  actor_name: string;
  created_at: string;
}

// Every project read carries the owner's name and who created it (a person or a Claude token).
const PEOPLE_COLUMNS = "ou.name AS owner_name, COALESCE(cu.name, (SELECT name FROM users WHERE id = ct.owner_id), 'Claude (' || ct.name || ')') AS created_by_name";
const PEOPLE_JOINS = `LEFT JOIN users ou ON ou.id = p.owner_id
       LEFT JOIN users cu ON cu.id = p.created_by
       LEFT JOIN api_tokens ct ON ct.id = p.created_by`;

/** Any project by id, archived ones too, with its name. */
export const findProjectNameById = (db: D1Database, id: string) => first<{ id: string; name: string }>(db, "SELECT id, name FROM projects WHERE id = ?", id);

export const findProjectByIdOrSlug = (db: D1Database, idOrSlug: string) =>
  first<ProjectRow>(db, `SELECT p.*, ${PEOPLE_COLUMNS} FROM projects p ${PEOPLE_JOINS} WHERE p.archived_at IS NULL AND (p.id = ?1 OR p.slug = ?1)`, idOrSlug);

/** Every active project, newest first, with its style's name, version, tokens and assets. */
export const listActiveProjectsWithStyle = (db: D1Database, ownerId?: string) =>
  all<ProjectWithStyleRow>(
    db,
    `SELECT p.*, ${PEOPLE_COLUMNS}, s.name AS style_name, s.current_version AS style_version, v.tokens_json, v.assets_json
       FROM projects p
       ${PEOPLE_JOINS}
       LEFT JOIN styles s ON s.id = p.style_id
       LEFT JOIN style_versions v ON v.style_id = s.id AND v.version = s.current_version
      WHERE p.archived_at IS NULL${ownerId ? " AND p.owner_id = ?" : ""}
      ORDER BY p.created_at DESC`,
    ...(ownerId ? [ownerId] : []),
  );

/** The newest 300 active projects, for matching a name a person typed. */
export const listRecentProjectNames = (db: D1Database) => all<{ id: string; name: string; slug: string }>(db, "SELECT id, name, slug FROM projects WHERE archived_at IS NULL ORDER BY created_at DESC LIMIT 300");

/** The settings JSON of every live project, read for its chosen key (settings.voiceKeyId). */
export const listProjectKeyChoices = (db: D1Database) => all<{ id: string; name: string; settings_json: string }>(db, "SELECT id, name, settings_json FROM projects WHERE archived_at IS NULL");

export const projectSlugTaken = async (db: D1Database, slug: string): Promise<boolean> => Boolean(await first(db, "SELECT 1 FROM projects WHERE slug = ?", slug));

/** All projects ever made, archived ones too: it picks the next card colour. */
export const countProjects = async (db: D1Database): Promise<number> => (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM projects"))?.n ?? 0;

export async function insertProject(
  db: D1Database,
  p: { id: string; slug: string; name: string; description: string; language: string; color: ProjectColor; customInstructions: string; settingsJson: string; createdBy: string | null; ownerId: string | null; at: string },
): Promise<void> {
  await run(
    db,
    `INSERT INTO projects (id, slug, name, description, language, status, color, custom_instructions, settings_json, created_by, owner_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?)`,
    p.id,
    p.slug,
    p.name,
    p.description,
    p.language,
    p.color,
    p.customInstructions,
    p.settingsJson,
    p.createdBy,
    p.ownerId,
    p.at,
    p.at,
  );
}

export const setProjectStyleId = (db: D1Database, projectId: string, styleId: string) => run(db, "UPDATE projects SET style_id = ? WHERE id = ?", styleId, projectId);

interface ProjectFields {
  name: string;
  description: string;
  language: string;
  status: string;
  color: string;
  customInstructions: string;
  settingsJson: string;
  brandingJson: string;
  ownerId: string | null;
}

/**
 * Save the project's fields. With `history`, the snapshot of the state before is recorded in
 * the same batch, so a change is never saved without the way back.
 */
export async function updateProjectFields(
  db: D1Database,
  u: {
    id: string;
    fields: ProjectFields;
    history: { id: string; snapshotJson: string; changed: string; note: string; actorKind: string; actorName: string } | null;
    at: string;
  },
): Promise<void> {
  const f = u.fields;
  const update = db
    .prepare("UPDATE projects SET name = ?, description = ?, language = ?, status = ?, color = ?, custom_instructions = ?, settings_json = ?, branding_json = ?, owner_id = ?, updated_at = ? WHERE id = ?")
    .bind(f.name, f.description, f.language, f.status, f.color, f.customInstructions, f.settingsJson, f.brandingJson, f.ownerId, u.at, u.id);
  if (!u.history) {
    await update.run();
    return;
  }
  const h = u.history;
  await batch(db, [
    db
      .prepare("INSERT INTO project_history (id, project_id, snapshot_json, changed, note, actor_kind, actor_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(h.id, u.id, h.snapshotJson, h.changed, h.note, h.actorKind, h.actorName, u.at),
    update,
  ]);
}

export const listProjectHistoryRows = (db: D1Database, projectId: string, limit: number) =>
  all<HistoryRow>(db, "SELECT id, changed, note, actor_kind, actor_name, created_at FROM project_history WHERE project_id = ? ORDER BY created_at DESC LIMIT ?", projectId, limit);

export const findHistoryEntry = (db: D1Database, id: string, projectId: string) =>
  first<{ snapshot_json: string; created_at: string }>(db, "SELECT snapshot_json, created_at FROM project_history WHERE id = ? AND project_id = ?", id, projectId);

export const countProjectHistory = async (db: D1Database, projectId: string): Promise<number> => (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM project_history WHERE project_id = ?", projectId))?.n ?? 0;

/** Point the project at its new style copy. */
export const setProjectStyleCopy = (db: D1Database, projectId: string, styleId: string, at: string) => run(db, "UPDATE projects SET style_id = ?, updated_at = ? WHERE id = ?", styleId, at, projectId);

export const archiveProjectRow = (db: D1Database, id: string, slug: string, at: string) => run(db, "UPDATE projects SET archived_at = ?, slug = ? WHERE id = ?", at, slug, id);
