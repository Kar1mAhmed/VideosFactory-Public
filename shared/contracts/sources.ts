// What the source-package routes send and receive: a package (the code and documents a video
// was built from), its versions, its files and the manifest the save and restore scripts use.
// Pure types and constants; the Worker builds these in features/sources/sources.view.ts.

/** How a package relates to the one it was made from. */
export const SOURCE_RELATIONS = ["edit", "translation", "remix"] as const;
export type SourceRelation = (typeof SOURCE_RELATIONS)[number];

/** A package in a list, and at the top of its own page. */
export interface SourceView {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  summary: string;
  language: string;
  version: number;
  parentId: string | null;
  parentVersion: number | null;
  parentTitle: string | null;
  relation: "" | SourceRelation;
  fileCount: number;
  size: number;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /api/sources */
export interface SourceListResponse {
  sources: SourceView[];
}

/** One saved version of a package, newest first in a list. */
export interface SourceVersionView {
  version: number;
  note: string;
  fileCount: number;
  size: number;
  createdAt: string;
  createdByName: string | null;
}

/** The version a package's page shows. */
export interface PackageShownView {
  version: number;
  note: string;
  docs: string;
  meta: Record<string, unknown>;
  createdAt: string;
  createdByName: string | null;
}

/** A file of a package (or a component) on its page. `origin` is "blob", "unlinked" or a pointer such as "sound:<slug>". */
export interface PackageFileView {
  path: string;
  size: number;
  origin: string;
  text: boolean;
}

export interface SourceChildView {
  id: string;
  title: string;
  language: string;
  relation: string;
  fromVersion: number | null;
}

export interface SourceVideoView {
  id: string;
  title: string;
  status: string;
  sourceVersion: number | null;
  hasFile: boolean;
  fileRemoved: boolean;
}

/** Packages made from this one, and the videos rendered from it. */
export interface SourceLinksView {
  children: SourceChildView[];
  videos: SourceVideoView[];
}

/** GET /api/sources/:id */
export interface SourceDetailView extends SourceLinksView {
  source: SourceView;
  shown: PackageShownView;
  files: PackageFileView[];
  versions: SourceVersionView[];
}

/** A file in the manifest restore-source.mjs and get-component.mjs read. */
export interface ManifestFileView {
  path: string;
  sha256: string;
  size: number;
  origin: string;
}

/** GET /api/dl/sources/:id/manifest */
export interface SourceManifestView {
  id: string;
  title: string;
  version: number;
  meta: Record<string, unknown>;
  files: ManifestFileView[];
}

/** One file in the manifest save-source.mjs and save-component.mjs send. */
export interface PackageManifestFileInput {
  path: string;
  sha256: string;
  size: number;
  md5?: string;
}

/** The body of POST /api/dl/sources/:id/commit and /api/dl/components/:id/commit. */
export interface PackageManifestInput {
  note?: string;
  meta?: Record<string, unknown>;
  files: PackageManifestFileInput[];
}

/** The answer to a source commit: the hashes still missing, or the saved version. */
export interface SourceCommitResult {
  ok: boolean;
  /** Media files that are in no library: recorded by path and hash, with nothing to fetch on restore. */
  unlinked?: string[];
  /** Hashes that must be uploaded before the version can be saved. */
  missing: string[];
  version?: number;
  files?: number;
  size?: number;
  newBytes?: number;
  reused?: string[];
}

/** PUT /api/dl/sources/:id/blob/:sha and PUT /api/dl/components/:id/blob/:sha: one stored file of a package. */
export interface BlobUploadResponse {
  ok: true;
  size: number;
}
