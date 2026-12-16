// Component rows as the API sends them. The types live in shared/contracts/components.ts.
import type {
  ComponentDetailView,
  ComponentManifestView,
  ComponentUseView,
  ComponentVersionView,
  ComponentView,
} from "../../../../shared/contracts/components";
import { manifestFileView, packageFileView, shownVersionView } from "../sources";
import type { ComponentRow, ComponentUseRow, ComponentVersionListRow } from "./components.repo";
import type { ComponentDetail, LoadedComponent } from "./components.types";

export const componentView = (r: ComponentRow): ComponentView => ({
  id: r.id,
  slug: r.slug,
  name: r.name,
  kind: r.kind,
  projectId: r.project_id,
  projectName: r.project_name ?? null,
  summary: r.summary,
  useWhen: r.use_when,
  avoidWhen: r.avoid_when,
  alwaysUse: Boolean(r.always_use),
  status: r.status,
  version: r.current_version,
  hasPreview: Boolean(r.preview_key),
  forkedFrom: r.forked_from,
  originSource: r.origin_source,
  uses: r.uses ?? 0,
  lastUsed: r.last_used ?? null,
  fileCount: r.file_count ?? 0,
  size: r.size ?? 0,
  createdByName: r.created_by_name ?? null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export const componentVersionView = (v: ComponentVersionListRow): ComponentVersionView => ({
  version: v.version,
  note: v.note,
  fileCount: v.file_count,
  size: v.size,
  createdAt: v.created_at,
  createdByName: v.created_by_name,
  uses: v.uses,
});

export const componentUseView = (u: ComponentUseRow): ComponentUseView => ({
  version: u.version,
  sourceId: u.source_id,
  sourceVersion: u.source_version,
  modified: Boolean(u.modified),
  usedAt: u.created_at,
  title: u.title,
  projectName: u.project_name,
});

export const componentDetailView = ({ loaded, versions, uses }: ComponentDetail): ComponentDetailView => ({
  component: componentView(loaded.component),
  shown: shownVersionView(loaded.version, loaded.meta),
  files: loaded.files.map(packageFileView),
  versions: versions.map(componentVersionView),
  uses: uses.map(componentUseView),
});

export const componentManifestView = (loaded: LoadedComponent): ComponentManifestView => ({
  id: loaded.component.id,
  slug: loaded.component.slug,
  name: loaded.component.name,
  version: loaded.version.version,
  current: loaded.component.current_version,
  meta: loaded.meta,
  files: loaded.files.map(manifestFileView),
});
