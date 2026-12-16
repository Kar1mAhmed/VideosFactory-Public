// Projects: finding one by id, slug or name, the list, creating one on its own style copy,
// saving changes with a history entry, restoring an earlier state, moving to another library
// style, archiving, and the project page. Settings rules are in settings.rules.ts, the setup
// checklist in setup.rules.ts, the edits Claude makes while setting a project up in edits.service.ts.
import { normalizeBranding } from "../../../../shared/domain/branding";
import { PROJECT_COLORS, PROJECT_STATUSES } from "../../../../shared/contracts/projects";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { slugify } from "../../platform/slug";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { findActiveUser } from "../auth";
import { type StyleRow, archiveStyleCopy, findStyleSummary, forkStyle, getStyleRow } from "../styles";
import {
  type HistoryRow,
  type ProjectRow,
  type ProjectWithStyleRow,
  archiveProjectRow,
  countProjects,
  findHistoryEntry,
  findProjectByIdOrSlug,
  findProjectNameById,
  insertProject,
  listActiveProjectsWithStyle,
  listProjectHistoryRows,
  listRecentProjectNames,
  projectSlugTaken,
  setProjectStyleCopy,
  setProjectStyleId,
  updateProjectFields,
} from "./projects.repo";
import { brandingOf, changedBrandingLabels, changedSettingLabels, normalizeSettings, settingsOf } from "./settings.rules";

export type { HistoryRow, ProjectRow, ProjectWithStyleRow } from "./projects.repo";

export async function getProjectRow(env: Env, idOrSlug: string): Promise<ProjectRow> {
  const row = await findProjectByIdOrSlug(env.DB, idOrSlug);
  if (!row) throw fail(404, "That project does not exist.");
  return row;
}

// A person names a project the way they know it: by id, by slug or by name.
export async function findProject(env: Env, ref: unknown): Promise<ProjectRow> {
  const key = text(ref, 120);
  if (!key) throw fail(400, "Say which project: pass its id, slug or name.");
  const row = await findProjectByIdOrSlug(env.DB, key);
  if (row) return row;
  const results = await listRecentProjectNames(env.DB);
  const lower = key.toLowerCase();
  const exact = results.filter((p) => p.name.toLowerCase() === lower);
  const hits = exact.length ? exact : results.filter((p) => p.name.toLowerCase().includes(lower));
  if (hits.length === 1) return getProjectRow(env, hits[0].id);
  const pool = hits.length ? hits : results;
  const list = pool.slice(0, 15).map((p) => `${p.name} (\`${p.slug}\`)`).join("; ") + (pool.length > 15 ? `; and ${pool.length - 15} more, see list_projects` : "");
  throw fail(404, hits.length > 1 ? `More than one project matches "${key}": ${list}. Use the id.` : `No project matches "${key}". Projects: ${list || "none yet"}.`);
}

/** Every active project, newest first, with its style's name, version, tokens and assets. */
/** Any project's id and name, archived ones too, or null when there is none (the owner of a style copy). */
export const findProjectName = (env: Env, id: string): Promise<{ id: string; name: string } | null> => findProjectNameById(env.DB, id);

/** The active projects; with `ownerId` (a creator), only the projects they own. */
export const listProjects = (env: Env, ownerId?: string): Promise<ProjectWithStyleRow[]> => listActiveProjectsWithStyle(env.DB, ownerId);

/** The ids of the active projects a creator owns, to limit a list to their work; undefined for the team (no limit). */
export const ownedProjectIds = async (env: Env, creatorId: string | undefined): Promise<string[] | undefined> =>
  creatorId ? (await listActiveProjectsWithStyle(env.DB, creatorId)).map((p) => p.id) : undefined;

/** What the project page shows besides the project: its style copy with the library style it came from. */
export interface ProjectDetail {
  row: ProjectRow;
  style: StyleRow | null;
  origin: { id: string; name: string; current_version: number } | null;
}

export async function getProjectDetail(env: Env, idOrSlug: string): Promise<ProjectDetail> {
  const row = await getProjectRow(env, idOrSlug);
  const style = row.style_id ? await getStyleRow(env, row.style_id).catch(() => null) : null;
  const origin = style?.origin_style_id ? await findStyleSummary(env, style.origin_style_id) : null;
  return { row, style, origin };
}

/** The id of an active team member, or a 400: only they can own a project. */
async function activeOwner(env: Env, id: string): Promise<string> {
  const found = await findActiveUser(env, id);
  if (!found) throw fail(400, "That person cannot own a project: they are not an active member.");
  return found.id;
}

/** A new draft project on its own copy of a library style. Owned by its creator unless another member is named. */
export async function createProject(
  env: Env,
  input: { name?: unknown; description?: unknown; language?: unknown; styleId?: unknown; customInstructions?: unknown; settings?: unknown; ownerId?: unknown },
  actor: Actor,
): Promise<ProjectRow> {
  const name = text(input.name, 80);
  if (!name) throw fail(400, "Give the project a name.");
  const source = text(input.styleId, 80);
  if (!source) throw fail(400, "Pick a style for the project.");
  const library = await getStyleRow(env, source);
  if (library.scope !== "library") throw fail(400, "Pick a style from the library.");
  // A creator starts from one of their own styles or one of the team's, never another creator's.
  if (actor.creatorId && library.owner_id !== null && library.owner_id !== actor.creatorId) throw fail(400, "Pick one of your styles or one of the team's.");

  // A creator's project (or one Claude makes with a creator's token) is always theirs.
  let owner: string | null = actor.creatorId ?? (actor.kind === "user" ? actor.id : null);
  if (!actor.creatorId && typeof input.ownerId === "string" && input.ownerId) owner = await activeOwner(env, input.ownerId);

  let slug = slugify(name, "project");
  if (await projectSlugTaken(env.DB, slug)) slug = `${slug}-${newId("x").slice(2, 6)}`;
  const count = await countProjects(env.DB);
  const id = newId("prj");
  await insertProject(env.DB, {
    id,
    slug,
    name,
    description: text(input.description, 400),
    language: text(input.language, 20) || "en",
    color: PROJECT_COLORS[count % PROJECT_COLORS.length],
    customInstructions: typeof input.customInstructions === "string" ? input.customInstructions.slice(0, 20000) : "",
    settingsJson: JSON.stringify(normalizeSettings(input.settings)),
    createdBy: actor.id,
    ownerId: owner,
    at: now(),
  });
  const style = await forkStyle(env, library.id, { scope: "project", projectId: id }, actor);
  await setProjectStyleId(env.DB, id, style.id);
  const row = await getProjectRow(env, id);
  await logActivity(env, actor, { action: "created", entityType: "project", entityId: row.id, projectId: row.id, summary: `Created project ${row.name}` });
  return row;
}

const snapshotOf = (row: ProjectRow) => ({
  name: row.name,
  description: row.description,
  language: row.language,
  status: row.status,
  customInstructions: row.custom_instructions,
  ownerId: row.owner_id,
  settings: settingsOf(row),
  branding: brandingOf(row),
});

const isIn = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

/**
 * Save what `changes` changes. A change worth recording (anything but the colour) keeps the
 * state before in the project's history, with `note`. Nothing changed returns the row as it was.
 * Not logged: callers log what they did. Without an actor the history names the system.
 */
export async function updateProject(env: Env, input: { id: string; changes: Record<string, unknown>; note?: string }, actor?: Actor): Promise<ProjectRow> {
  const row = await getProjectRow(env, input.id);
  const changes = input.changes;
  const name = changes.name === undefined ? row.name : text(changes.name, 80) || row.name;
  const description = changes.description === undefined ? row.description : text(changes.description, 400);
  const language = changes.language === undefined ? row.language : text(changes.language, 20) || row.language;
  const status = isIn(PROJECT_STATUSES, changes.status) ? changes.status : row.status;
  const color = isIn(PROJECT_COLORS, changes.color) ? changes.color : row.color;
  const instructions = typeof changes.customInstructions === "string" ? changes.customInstructions.slice(0, 20000) : row.custom_instructions;
  const before = settingsOf(row);
  const settings = changes.settings === undefined ? before : normalizeSettings(changes.settings, before);
  const brandingBefore = brandingOf(row);
  const branding = changes.branding === undefined ? brandingBefore : normalizeBranding(changes.branding, brandingBefore);
  let ownerId = row.owner_id;
  // A creator cannot give their project away (or take it back from history): the owner is what they see by.
  if (actor?.creatorId) ownerId = row.owner_id;
  else if (changes.ownerId === null || changes.ownerId === "") ownerId = null;
  else if (typeof changes.ownerId === "string" && changes.ownerId !== row.owner_id) ownerId = await activeOwner(env, changes.ownerId);
  const changed: string[] = [];
  if (name !== row.name) changed.push("name");
  if (description !== row.description) changed.push("description");
  if (language !== row.language) changed.push("language");
  if (status !== row.status) changed.push("status");
  if (instructions !== row.custom_instructions) changed.push("instructions");
  if (ownerId !== row.owner_id) changed.push("owner");
  changed.push(...changedBrandingLabels(branding, brandingBefore), ...changedSettingLabels(settings, before));
  const labels = [...new Set(changed)];
  if (!labels.length && color === row.color) return row;

  const fields = { name, description, language, status, color, customInstructions: instructions, settingsJson: JSON.stringify(settings), brandingJson: JSON.stringify(branding), ownerId };
  const history = labels.length
    ? {
        id: newId("ph"),
        snapshotJson: JSON.stringify(snapshotOf(row)),
        changed: labels.join(", "),
        note: (input.note ?? "").slice(0, 300),
        actorKind: actor?.kind ?? "system",
        actorName: actor?.name ?? "The system",
      }
    : null;
  await updateProjectFields(env.DB, { id: row.id, fields, history, at: now() });
  return getProjectRow(env, row.id);
}

/** The newest recorded changes (1 to 100 of them). */
export async function listProjectHistory(env: Env, idOrSlug: string, limit = 30): Promise<HistoryRow[]> {
  const project = await getProjectRow(env, idOrSlug);
  return listProjectHistoryRows(env.DB, project.id, Math.min(100, Math.max(1, limit)));
}

// Put the project back to how it was before one recorded change. The restore is
// itself recorded, so it can be undone too.
export async function restoreProject(env: Env, input: { project: string; historyId: string }, actor: Actor): Promise<ProjectRow> {
  const project = await getProjectRow(env, input.project);
  const entry = await findHistoryEntry(env.DB, input.historyId, project.id);
  if (!entry) throw fail(404, "That history entry does not exist for this project.");
  const snap = parseJson<Record<string, unknown>>(entry.snapshot_json, {});
  // The owner may have left since; keep the current one if so.
  const owner = typeof snap.ownerId === "string" ? await findActiveUser(env, snap.ownerId) : null;
  const row = await updateProject(
    env,
    {
      id: project.id,
      changes: { ...snap, ownerId: snap.ownerId === null ? null : owner ? snap.ownerId : undefined },
      note: `Restored the project to how it was before the change of ${entry.created_at.slice(0, 16).replace("T", " ")}`,
    },
    actor,
  );
  await logActivity(env, actor, { action: "restored", entityType: "project", entityId: row.id, projectId: row.id, summary: `Restored an earlier state of ${row.name}` });
  return row;
}

// Swap the project onto a fresh copy of another library style. The old copy is
// archived, not deleted, so its history stays.
async function moveToLibraryStyle(env: Env, input: { project: string; libraryStyleId: string }, actor: Actor): Promise<{ row: ProjectRow; style: StyleRow }> {
  const project = await getProjectRow(env, input.project);
  const library = await getStyleRow(env, input.libraryStyleId);
  if (library.scope !== "library") throw fail(400, "Pick a style from the library.");
  const style = await forkStyle(env, library.id, { scope: "project", projectId: project.id }, actor);
  await setProjectStyleCopy(env.DB, project.id, style.id, now());
  if (project.style_id) await archiveStyleCopy(env, project.style_id);
  return { row: await getProjectRow(env, project.id), style };
}

/** The dashboard's style change: logged without the style's name. */
export async function setProjectStyle(env: Env, input: { project: string; libraryStyleId: string }, actor: Actor): Promise<ProjectRow> {
  const { row } = await moveToLibraryStyle(env, input, actor);
  await logActivity(env, actor, { action: "changed-style", entityType: "project", entityId: row.id, projectId: row.id, summary: `Changed the style of ${row.name}` });
  return row;
}

/** The style change that names the new style copy: logged with its name, and the copy returned with the project. */
export async function setProjectStyleNamed(env: Env, input: { project: unknown; libraryStyleId: string }, actor: Actor): Promise<{ row: ProjectRow; style: StyleRow | null }> {
  const before = await findProject(env, input.project);
  const { row } = await moveToLibraryStyle(env, { project: before.id, libraryStyleId: input.libraryStyleId }, actor);
  const style = row.style_id ? await getStyleRow(env, row.style_id) : null;
  await logActivity(env, actor, { action: "changed-style", entityType: "project", entityId: row.id, projectId: row.id, summary: `Changed the style of ${row.name}${style ? ` to ${style.name}` : ""}` });
  return { row, style };
}

/** Archive a project. Its slug is freed (suffixed) so a new project can take the name. */
export async function archiveProject(env: Env, idOrSlug: string, actor: Actor): Promise<void> {
  const row = await getProjectRow(env, idOrSlug);
  await archiveProjectRow(env.DB, row.id, `${row.slug}-archived-${newId("x").slice(2, 8)}`, now());
  await logActivity(env, actor, { action: "archived", entityType: "project", entityId: row.id, projectId: row.id, summary: `Archived project ${row.name}` });
}
