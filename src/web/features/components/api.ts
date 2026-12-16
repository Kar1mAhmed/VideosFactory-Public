// The component library's calls. The only place a /components URL is written on the web side
// (a component's files are read through the sources feature's file reader).
import type { OkResponse } from "../../../../shared/contracts/common";
import type { ComponentDetailView, ComponentListResponse, ComponentPatchInput, ComponentResponse } from "../../../../shared/contracts/components";
import { request } from "../../lib/http";

/** Prefix of every components query key: invalidate it after a change. */
export const COMPONENTS_KEY = "/components";

export interface ComponentListParams {
  projectId: string;
  q: string;
  kind: string;
  retired: boolean;
}

/** The query key (the API path) of a project's components with these filters. */
export const componentsKey = ({ projectId, q, kind, retired }: ComponentListParams) =>
  `/components?${new URLSearchParams({ project: projectId, ...(q ? { q } : {}), ...(kind ? { kind } : {}), ...(retired ? { retired: "1" } : {}) })}`;
export const listComponents = (p: ComponentListParams) => request<ComponentListResponse>("GET", componentsKey(p));

/** The query key (the API path) of one component, at a version or the latest. */
export const componentKey = (id: string, version = "") => `/components/${id}${version ? `?version=${version}` : ""}`;
export const getComponent = (id: string, version = "") => request<ComponentDetailView>("GET", componentKey(id, version));
export const saveComponent = (id: string, patch: ComponentPatchInput) => request<ComponentResponse>("PATCH", `/components/${id}`, patch);
export const removeComponent = (id: string) => request<OkResponse>("DELETE", `/components/${id}`);

/** The preview picture; `bust` (its updatedAt) makes a new one show at once. */
export const componentPreviewUrl = (id: string, bust?: string) => `/api/components/${id}/preview${bust ? `?${encodeURIComponent(bust)}` : ""}`;
