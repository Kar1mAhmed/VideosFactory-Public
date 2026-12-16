// What the styles API sends and receives: the style library and each project's own copy, as
// versioned packages. Pure types; the Worker builds these in features/styles/styles.view.ts.
import type { StylePackage, StyleTokens } from "../domain/style";

/** library: shared, picked when a project is made. project: one project's own copy. */
export const STYLE_SCOPES = ["library", "project"] as const;
export type StyleScope = (typeof STYLE_SCOPES)[number];

/** One card in the library (GET /api/styles). Lists carry the tokens to draw a thumbnail. */
export interface StyleListItem {
  id: string;
  slug: string;
  name: string;
  summary: string;
  scope: StyleScope;
  version: number;
  updatedAt: string;
  tokens: StyleTokens;
  /** R2 key of the first example frame, or null. */
  cover: string | null;
  /** How many example frames the style has. Below MIN_EXAMPLE_FRAMES a library style cannot be picked. */
  frames: number;
  /** The creator who made a library style; null for the team's styles and for project copies. */
  ownerId: string | null;
}

/** One saved version, newest first. Keys are the database's, as sent today. */
export interface StyleVersionEntry {
  version: number;
  note: string;
  created_by_kind: string;
  created_by_name: string;
  created_at: string;
}

/** The style row in a style page. `project` is the project that owns a project copy. */
export interface StyleSummaryView {
  id: string;
  slug: string;
  name: string;
  summary: string;
  scope: StyleScope;
  project: { id: string; name: string } | null;
  originStyleId: string | null;
  originVersion: number | null;
  currentVersion: number;
  updatedAt: string;
  /** The creator who made a library style; null for the team's styles and for project copies. */
  ownerId: string | null;
}

/** GET /api/styles/:id (and the reply to a save or restore): one version of a style with its version list. */
export interface StyleDetailView {
  style: StyleSummaryView;
  version: number;
  package: StylePackage;
  versions: StyleVersionEntry[];
}

/** POST /api/styles: a new library style, copied from `fromStyleId` when given, else the default package. */
export interface StyleCreateInput {
  name: string;
  summary?: string;
  fromStyleId?: string;
}

/** PUT /api/styles/:id: a new version. `baseVersion` is the version the edit started from. */
export interface StyleSaveInput {
  name?: string;
  summary?: string;
  package: StylePackage;
  note?: string;
  baseVersion?: number;
}

/** POST /api/styles/:id/restore */
export interface StyleRestoreInput {
  version: number;
}

/** POST /api/styles/:id/publish: copy a project's style into the library. */
export interface StylePublishInput {
  name: string;
}

/** GET /api/styles: the library. */
export interface StyleListResponse {
  styles: StyleListItem[];
}

/** POST /api/styles and POST /api/styles/:id/publish: the new library style. */
export interface StyleCreatedResponse {
  id: string;
}

/** POST /api/dl/style-assets/:id (the signed link from get_style_upload_link): the picture was added. */
export interface StyleAssetUploadResponse {
  ok: true;
  asset_id: string;
  style: string;
  version: number;
  /** Example frames the style has now. */
  frames: number;
  /** How many more example frames it needs before a project can pick it (0 when ready). */
  frames_missing: number;
}
