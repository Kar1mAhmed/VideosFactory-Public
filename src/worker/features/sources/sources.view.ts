// Source rows as the API sends them. The types live in shared/contracts/sources.ts.
import type {
  ManifestFileView,
  PackageFileView,
  PackageShownView,
  SourceChildView,
  SourceDetailView,
  SourceLinksView,
  SourceManifestView,
  SourceVersionView,
  SourceVideoView,
  SourceView,
} from "../../../../shared/contracts/sources";
import type { VideoOfSourceRow } from "../media";
import type { SourceChildRow, SourceRow, VersionListRow, VersionRow } from "./sources.repo";
import { type SourceFile, isTextFile } from "./sources.rules";
import type { LoadedSource, SourceDetail, SourceLinks } from "./sources.types";

export const sourceView = (r: SourceRow): SourceView => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project_name ?? "",
  title: r.title,
  summary: r.summary,
  language: r.language,
  version: r.current_version,
  parentId: r.parent_id,
  parentVersion: r.parent_version,
  parentTitle: r.parent_title ?? null,
  relation: r.relation,
  fileCount: r.file_count ?? 0,
  size: r.size ?? 0,
  createdByName: r.created_by_name ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const sourceVersionView = (v: VersionListRow): SourceVersionView => ({
  version: v.version,
  note: v.note,
  fileCount: v.file_count,
  size: v.size,
  createdAt: v.created_at,
  createdByName: v.created_by_name,
});

const sourceChildView = (c: SourceChildRow): SourceChildView => ({
  id: c.id,
  title: c.title,
  language: c.language,
  relation: c.relation,
  fromVersion: c.parent_version,
});

const sourceVideoView = (v: VideoOfSourceRow): SourceVideoView => ({
  id: v.id,
  title: v.title,
  status: v.status,
  sourceVersion: v.source_version,
  hasFile: Boolean(v.file_key),
  fileRemoved: Boolean(v.file_removed_at),
});

/** The version a package's (or a component's) page shows. */
export const shownVersionView = (
  v: Pick<VersionRow, "version" | "note" | "docs_md" | "created_at" | "created_by_name">,
  meta: Record<string, unknown>,
): PackageShownView => ({
  version: v.version,
  note: v.note,
  docs: v.docs_md,
  meta,
  createdAt: v.created_at,
  createdByName: v.created_by_name ?? null,
});

export const packageFileView = (f: SourceFile): PackageFileView => ({ path: f.path, size: f.size, origin: f.origin, text: isTextFile(f.path) });

export const manifestFileView = (f: SourceFile): ManifestFileView => ({ path: f.path, sha256: f.sha256, size: f.size, origin: f.origin });

export const sourceLinksView = (links: SourceLinks): SourceLinksView => ({
  children: links.children.map(sourceChildView),
  videos: links.videos.map(sourceVideoView),
});

export const sourceDetailView = ({ loaded, versions, links }: SourceDetail): SourceDetailView => ({
  source: sourceView(loaded.source),
  shown: shownVersionView(loaded.version, loaded.meta),
  files: loaded.files.map(packageFileView),
  versions: versions.map(sourceVersionView),
  ...sourceLinksView(links),
});

export const sourceManifestView = (loaded: LoadedSource): SourceManifestView => ({
  id: loaded.source.id,
  title: loaded.source.title,
  version: loaded.version.version,
  meta: loaded.meta,
  files: loaded.files.map(manifestFileView),
});
