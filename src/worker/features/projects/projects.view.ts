// Project rows as the API sends them (types in shared/contracts/projects.ts).
import type { ProjectDetailView, ProjectHistoryEntry, ProjectListItem, ProjectView } from "../../../../shared/contracts/projects";
import { parseJson } from "../../platform/db";
import type { HistoryRow, ProjectRow, ProjectWithStyleRow } from "./projects.repo";
import type { ProjectDetail } from "./projects.service";
import { brandingOf, settingsOf } from "./settings.rules";
import { projectSetup } from "./setup.rules";

export function projectView(row: ProjectRow): ProjectView {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    language: row.language,
    status: row.status,
    color: row.color,
    styleId: row.style_id,
    customInstructions: row.custom_instructions,
    settings: settingsOf(row),
    branding: brandingOf(row),
    ownerId: row.owner_id,
    ownerName: row.owner_name ?? null,
    createdByName: row.created_by_name ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function projectListItem(r: ProjectWithStyleRow): ProjectListItem {
  return {
    ...projectView(r),
    styleName: r.style_name,
    styleVersion: r.style_version,
    styleTokens: parseJson<unknown>(r.tokens_json, null),
    styleCover: parseJson<{ kind?: string; key?: string }[]>(r.assets_json, []).find((a) => a.kind === "example")?.key ?? null,
  };
}

export const historyEntry = (r: HistoryRow): ProjectHistoryEntry => ({ id: r.id, changed: r.changed, note: r.note, byKind: r.actor_kind, byName: r.actor_name, at: r.created_at });

/** The project page: the project, its setup checklist, scripts waiting for review, and its style copy with the library style it came from. */
/** The project page; the scripts waiting for review are counted by scripts (the route asks). */
export const projectDetailView = (d: ProjectDetail, scriptsToReview: number): ProjectDetailView => ({
  setup: projectSetup(d.row),
  scriptsToReview,
  project: projectView(d.row),
  style: d.style ? { id: d.style.id, name: d.style.name, version: d.style.current_version, originVersion: d.style.origin_version, origin: d.origin } : null,
});
