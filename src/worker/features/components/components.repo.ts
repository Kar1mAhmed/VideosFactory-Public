// SQL of the component library, and nothing else: components, their versions, the preview
// picture's key and which video sources used them. Rows in, rows out.
import type { ComponentStatus } from "../../../../shared/contracts/components";
import { all, first, run } from "../../platform/db";

export interface ComponentRow {
  id: string;
  slug: string;
  name: string;
  kind: string;
  project_id: string;
  project_name?: string | null;
  summary: string;
  use_when: string;
  avoid_when: string;
  always_use: number;
  status: ComponentStatus;
  current_version: number;
  preview_key: string | null;
  preview_type: string | null;
  forked_from: string | null;
  forked_version: number | null;
  origin_source: string | null;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  uses?: number | null;
  last_used?: string | null;
  file_count?: number | null;
  size?: number | null;
}

export interface ComponentVersionRow {
  component_id: string;
  version: number;
  note: string;
  docs_md: string;
  meta_json: string;
  files_json: string;
  file_count: number;
  size: number;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
}

export interface ComponentVersionListRow {
  version: number;
  note: string;
  file_count: number;
  size: number;
  created_at: string;
  created_by_name: string | null;
  uses: number;
}

export interface ComponentUseRow {
  version: number;
  source_id: string;
  source_version: number;
  modified: number;
  created_at: string;
  title: string;
  project_name: string;
}

const SELECT = `SELECT c.*, p.name AS project_name, v.file_count, v.size,
    (SELECT COUNT(DISTINCT u2.source_id) FROM component_uses u2 WHERE u2.component_id = c.id) AS uses,
    (SELECT MAX(u3.created_at) FROM component_uses u3 WHERE u3.component_id = c.id) AS last_used,
    COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name
  FROM components c LEFT JOIN projects p ON p.id = c.project_id
  LEFT JOIN component_versions v ON v.component_id = c.id AND v.version = c.current_version
  LEFT JOIN users u ON u.id = c.created_by LEFT JOIN api_tokens t ON t.id = c.created_by`;

// ---- components ----

export const findActiveComponent = (db: D1Database, id: string, slug: string) =>
  first<ComponentRow>(db, `${SELECT} WHERE c.archived_at IS NULL AND (c.id = ? OR c.slug = ?)`, id, slug);

interface ComponentListFilter {
  projectId?: string;
  /** Already checked against the known kinds. */
  kind?: string;
  /** Lower-cased words; every one must appear in the name, slug, summary, use notes or COMPONENT.md. */
  words: string[];
  includeRetired?: boolean;
}

export function listSavedComponents(db: D1Database, filter: ComponentListFilter): Promise<ComponentRow[]> {
  const where = ["c.archived_at IS NULL", "c.current_version > 0"];
  const binds: string[] = [];
  if (!filter.includeRetired) where.push("c.status = 'active'");
  if (filter.projectId) {
    where.push("c.project_id = ?");
    binds.push(filter.projectId);
  }
  if (filter.kind) {
    where.push("c.kind = ?");
    binds.push(filter.kind);
  }
  for (const word of filter.words) {
    where.push("(LOWER(c.name) LIKE ? OR c.slug LIKE ? OR LOWER(c.summary) LIKE ? OR LOWER(c.use_when) LIKE ? OR LOWER(COALESCE(v.docs_md, '')) LIKE ?)");
    const like = `%${word.replace(/[%_]/g, "")}%`;
    binds.push(like, like, like, like, like);
  }
  return all<ComponentRow>(db, `${SELECT} WHERE ${where.join(" AND ")} ORDER BY c.always_use DESC, uses DESC, c.updated_at DESC LIMIT 500`, ...binds);
}

/** Any component with this slug, archived ones included: a slug is never reused. */
export const findComponentBySlug = (db: D1Database, slug: string) => first<{ id: string }>(db, "SELECT id FROM components WHERE slug = ?", slug);

export const insertComponent = (
  db: D1Database,
  c: {
    id: string;
    slug: string;
    name: string;
    kind: string;
    projectId: string;
    summary: string;
    useWhen: string;
    avoidWhen: string;
    forkedFrom: string | null;
    forkedVersion: number | null;
    originSource: string | null;
    createdBy: string | null;
    at: string;
  },
) =>
  run(
    db,
    `INSERT INTO components (id, slug, name, kind, project_id, summary, use_when, avoid_when, forked_from, forked_version, origin_source, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    c.id,
    c.slug,
    c.name,
    c.kind,
    c.projectId,
    c.summary,
    c.useWhen,
    c.avoidWhen,
    c.forkedFrom,
    c.forkedVersion,
    c.originSource,
    c.createdBy,
    c.at,
    c.at,
  );

export const updateComponentDetails = (
  db: D1Database,
  id: string,
  c: { name: string; kind: string; summary: string; useWhen: string; avoidWhen: string; alwaysUse: number; status: ComponentStatus; at: string },
) =>
  run(
    db,
    "UPDATE components SET name = ?, kind = ?, summary = ?, use_when = ?, avoid_when = ?, always_use = ?, status = ?, updated_at = ? WHERE id = ?",
    c.name,
    c.kind,
    c.summary,
    c.useWhen,
    c.avoidWhen,
    c.alwaysUse,
    c.status,
    c.at,
    id,
  );

export const archiveComponentRow = (db: D1Database, id: string, at: string) => run(db, "UPDATE components SET archived_at = ? WHERE id = ?", at, id);

export const setComponentPreview = (db: D1Database, id: string, key: string, type: string, at: string) =>
  run(db, "UPDATE components SET preview_key = ?, preview_type = ?, updated_at = ? WHERE id = ?", key, type, at, id);

export const countSavedActiveComponents = (db: D1Database) =>
  first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM components WHERE archived_at IS NULL AND status = 'active' AND current_version > 0");

// ---- versions ----

/** A new version row and the component moved to it, in one batch. */
export const insertComponentVersionAndBump = (
  db: D1Database,
  v: {
    componentId: string;
    version: number;
    note: string;
    docs: string;
    metaJson: string;
    filesJson: string;
    fileCount: number;
    size: number;
    createdBy: string | null;
    at: string;
  },
) =>
  db.batch([
    db
      .prepare(
        "INSERT INTO component_versions (component_id, version, note, docs_md, meta_json, files_json, file_count, size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(v.componentId, v.version, v.note, v.docs, v.metaJson, v.filesJson, v.fileCount, v.size, v.createdBy, v.at),
    db.prepare("UPDATE components SET current_version = ?, updated_at = ? WHERE id = ?").bind(v.version, v.at, v.componentId),
  ]);

export const findComponentVersion = (db: D1Database, componentId: string, version: number) =>
  first<ComponentVersionRow>(
    db,
    `SELECT v.*, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name FROM component_versions v
     LEFT JOIN users u ON u.id = v.created_by LEFT JOIN api_tokens t ON t.id = v.created_by WHERE v.component_id = ? AND v.version = ?`,
    componentId,
    version,
  );

export const listComponentVersionRows = (db: D1Database, componentId: string) =>
  all<ComponentVersionListRow>(
    db,
    `SELECT v.version, v.note, v.file_count, v.size, v.created_at, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name,
       (SELECT COUNT(DISTINCT cu.source_id) FROM component_uses cu WHERE cu.component_id = v.component_id AND cu.version = v.version) AS uses
     FROM component_versions v LEFT JOIN users u ON u.id = v.created_by LEFT JOIN api_tokens t ON t.id = v.created_by WHERE v.component_id = ? ORDER BY v.version DESC`,
    componentId,
  );

// ---- uses ----

/** Any component (archived ones too) by id or slug, for recording a use. */
export const findComponentIdByRef = (db: D1Database, ref: string) => first<{ id: string }>(db, "SELECT id FROM components WHERE id = ? OR slug = ?", ref, ref);

export const upsertComponentUse = (
  db: D1Database,
  u: { componentId: string; version: number; sourceId: string; sourceVersion: number; modified: number; at: string },
) =>
  run(
    db,
    "INSERT OR REPLACE INTO component_uses (component_id, version, source_id, source_version, modified, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    u.componentId,
    u.version,
    u.sourceId,
    u.sourceVersion,
    u.modified,
    u.at,
  );

export const listComponentUseRows = (db: D1Database, componentId: string) =>
  all<ComponentUseRow>(
    db,
    `SELECT u.version, u.source_id, MAX(u.source_version) AS source_version, MAX(u.modified) AS modified, MAX(u.created_at) AS created_at, s.title, p.name AS project_name
     FROM component_uses u JOIN sources s ON s.id = u.source_id JOIN projects p ON p.id = s.project_id
     WHERE u.component_id = ? AND s.archived_at IS NULL GROUP BY u.source_id, u.version ORDER BY created_at DESC LIMIT 60`,
    componentId,
  );
