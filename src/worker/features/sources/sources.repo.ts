// SQL of source packages, and nothing else: packages, their versions, the blob index, and the
// rows of other tables a package is matched against or tied to (library sounds and images,
// voiceovers, videos). Rows in, rows out.
import type { SourceRelation } from "../../../../shared/contracts/sources";
import { all, first, run } from "../../platform/db";

export interface SourceRow {
  id: string;
  project_id: string;
  project_name?: string;
  title: string;
  summary: string;
  language: string;
  current_version: number;
  parent_id: string | null;
  parent_version: number | null;
  parent_title?: string | null;
  relation: "" | SourceRelation;
  created_by: string | null;
  created_by_name?: string | null;
  created_at: string;
  updated_at: string;
  file_count?: number | null;
  size?: number | null;
}

export interface VersionRow {
  source_id: string;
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

export interface VersionListRow {
  version: number;
  note: string;
  file_count: number;
  size: number;
  created_at: string;
  created_by_name: string | null;
}

export interface SourceChildRow {
  id: string;
  title: string;
  language: string;
  relation: string;
  parent_version: number | null;
}

const SELECT = `SELECT s.*, p.name AS project_name, ps.title AS parent_title, v.file_count, v.size,
    COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name
  FROM sources s JOIN projects p ON p.id = s.project_id
  LEFT JOIN sources ps ON ps.id = s.parent_id
  LEFT JOIN source_versions v ON v.source_id = s.id AND v.version = s.current_version
  LEFT JOIN users u ON u.id = s.created_by LEFT JOIN api_tokens t ON t.id = s.created_by`;

// ---- packages ----

export const findActiveSourceById = (db: D1Database, id: string) => first<SourceRow>(db, `${SELECT} WHERE s.archived_at IS NULL AND s.id = ?`, id);

interface SourceListFilter {
  projectId?: string;
  language?: string;
  /** Lower-cased words; every one must appear in the title, the summary or SOURCE.md. */
  words: string[];
}

export function listActiveSources(db: D1Database, filter: SourceListFilter): Promise<SourceRow[]> {
  const where = ["s.archived_at IS NULL"];
  const binds: string[] = [];
  if (filter.projectId) {
    where.push("s.project_id = ?");
    binds.push(filter.projectId);
  }
  if (filter.language) {
    where.push("s.language = ?");
    binds.push(filter.language);
  }
  for (const word of filter.words) {
    where.push("(LOWER(s.title) LIKE ? OR LOWER(s.summary) LIKE ? OR LOWER(COALESCE(v.docs_md, '')) LIKE ?)");
    const like = `%${word.replace(/[%_]/g, "")}%`;
    binds.push(like, like, like);
  }
  return all<SourceRow>(db, `${SELECT} WHERE ${where.join(" AND ")} ORDER BY s.updated_at DESC LIMIT 1000`, ...binds);
}

export const insertSource = (
  db: D1Database,
  s: {
    id: string;
    projectId: string;
    title: string;
    summary: string;
    language: string;
    parentId: string | null;
    parentVersion: number | null;
    relation: string;
    createdBy: string | null;
    at: string;
  },
) =>
  run(
    db,
    "INSERT INTO sources (id, project_id, title, summary, language, parent_id, parent_version, relation, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    s.id,
    s.projectId,
    s.title,
    s.summary,
    s.language,
    s.parentId,
    s.parentVersion,
    s.relation,
    s.createdBy,
    s.at,
    s.at,
  );

export const updateSourceDetails = (db: D1Database, id: string, s: { title: string; summary: string; language: string; at: string }) =>
  run(db, "UPDATE sources SET title = ?, summary = ?, language = ?, updated_at = ? WHERE id = ?", s.title, s.summary, s.language, s.at, id);

export const archiveSourceRow = (db: D1Database, id: string, at: string) => run(db, "UPDATE sources SET archived_at = ? WHERE id = ?", at, id);

// ---- blobs and versions ----

export const insertBlob = (db: D1Database, sha: string, size: number, at: string) =>
  run(db, "INSERT OR IGNORE INTO source_blobs (sha256, size, created_at) VALUES (?, ?, ?)", sha, size, at);

/** The hashes of `part` that are already stored. Called with at most 80 hashes. */
export const listStoredBlobHashes = (db: D1Database, part: string[]) =>
  all<{ sha256: string }>(db, `SELECT sha256 FROM source_blobs WHERE sha256 IN (${part.map(() => "?").join(",")})`, ...part);

export const insertVersionAndBump = (
  db: D1Database,
  v: {
    sourceId: string;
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
        "INSERT INTO source_versions (source_id, version, note, docs_md, meta_json, files_json, file_count, size, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      )
      .bind(v.sourceId, v.version, v.note, v.docs, v.metaJson, v.filesJson, v.fileCount, v.size, v.createdBy, v.at),
    db.prepare("UPDATE sources SET current_version = ?, updated_at = ? WHERE id = ?").bind(v.version, v.at, v.sourceId),
  ]);

export const findVersion = (db: D1Database, sourceId: string, version: number) =>
  first<VersionRow>(
    db,
    `SELECT v.*, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name FROM source_versions v
     LEFT JOIN users u ON u.id = v.created_by LEFT JOIN api_tokens t ON t.id = v.created_by WHERE v.source_id = ? AND v.version = ?`,
    sourceId,
    version,
  );

export const updateVersionFiles = (db: D1Database, sourceId: string, version: number, filesJson: string) =>
  run(db, "UPDATE source_versions SET files_json = ? WHERE source_id = ? AND version = ?", filesJson, sourceId, version);

export const listVersions = (db: D1Database, sourceId: string) =>
  all<VersionListRow>(
    db,
    `SELECT v.version, v.note, v.file_count, v.size, v.created_at, COALESCE(u.name, (SELECT name FROM users WHERE id = t.owner_id), 'Claude (' || t.name || ')') AS created_by_name FROM source_versions v
     LEFT JOIN users u ON u.id = v.created_by LEFT JOIN api_tokens t ON t.id = v.created_by WHERE v.source_id = ? ORDER BY v.version DESC`,
    sourceId,
  );

export const listChildSources = (db: D1Database, sourceId: string) =>
  all<SourceChildRow>(
    db,
    "SELECT id, title, language, relation, parent_version FROM sources WHERE parent_id = ? AND archived_at IS NULL ORDER BY created_at",
    sourceId,
  );
