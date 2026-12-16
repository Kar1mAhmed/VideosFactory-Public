// What the component routes send and receive: reusable code pieces kept as versioned
// packages, their versions, the videos that used them and the manifest the scripts use.
// Pure types and constants; the Worker builds these in features/components/components.view.ts.
import { COMPONENT_KINDS as STYLE_COMPONENT_KINDS } from "../domain/style";
import type { ManifestFileView, PackageFileView, PackageShownView } from "./sources";

/** The style's component kinds, plus "helper" for code with no picture. */
export const COMPONENT_KINDS = [...STYLE_COMPONENT_KINDS, "helper"] as const;
export type ComponentKind = (typeof COMPONENT_KINDS)[number];

export const COMPONENT_STATUSES = ["active", "retired"] as const;
export type ComponentStatus = (typeof COMPONENT_STATUSES)[number];

/** A component in a list, and at the top of its own page. */
export interface ComponentView {
  id: string;
  slug: string;
  name: string;
  kind: string;
  projectId: string;
  projectName: string | null;
  summary: string;
  useWhen: string;
  avoidWhen: string;
  alwaysUse: boolean;
  status: ComponentStatus;
  version: number;
  hasPreview: boolean;
  forkedFrom: string | null;
  originSource: string | null;
  uses: number;
  lastUsed: string | null;
  fileCount: number;
  size: number;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
}

/** GET /api/components */
export interface ComponentListResponse {
  components: ComponentView[];
}

/** PATCH /api/components/:id */
export interface ComponentResponse {
  component: ComponentView;
}

/** One saved version, with how many video sources used it. */
export interface ComponentVersionView {
  version: number;
  note: string;
  fileCount: number;
  size: number;
  createdAt: string;
  createdByName: string | null;
  uses: number;
}

/** A video source that used the component. */
export interface ComponentUseView {
  version: number;
  sourceId: string;
  sourceVersion: number;
  modified: boolean;
  usedAt: string;
  title: string;
  projectName: string;
}

/** GET /api/components/:id */
export interface ComponentDetailView {
  component: ComponentView;
  shown: PackageShownView;
  files: PackageFileView[];
  versions: ComponentVersionView[];
  uses: ComponentUseView[];
}

/** GET /api/dl/components/:id/manifest */
export interface ComponentManifestView {
  id: string;
  slug: string;
  name: string;
  version: number;
  current: number;
  meta: Record<string, unknown>;
  files: ManifestFileView[];
}

/** The answer to POST /api/dl/components/:id/commit. */
export interface ComponentCommitResult {
  ok: boolean;
  /** Hashes that must be uploaded before the version can be saved. */
  missing: string[];
  version?: number;
  files?: number;
  size?: number;
  changed?: boolean;
  pointers?: string[];
}

/** What the commit link answers: the result with the component's id and slug. */
export interface ComponentCommitView extends ComponentCommitResult {
  id: string;
  slug: string;
}

/** The body of PATCH /api/components/:id. Every field is optional. */
export interface ComponentPatchInput {
  name?: string;
  kind?: string;
  summary?: string;
  useWhen?: string;
  avoidWhen?: string;
  alwaysUse?: boolean;
  status?: ComponentStatus;
}

/** PUT /api/dl/components/:id/preview: the stored preview picture. */
export interface ComponentPreviewResponse {
  ok: true;
  size: number;
}
