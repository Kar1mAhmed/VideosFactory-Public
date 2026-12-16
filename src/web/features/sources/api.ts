// The source packages' calls. The only place a /sources URL is written on the web side. The file
// reader here also serves component packages, which store their files the same way.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { SourceDetailView, SourceListResponse } from "../../../../shared/contracts/sources";
import { ApiError, request } from "../../lib/http";

/** Prefix of every sources query key: invalidate it after a change. */
export const SOURCES_KEY = "/sources";

export interface SourceListParams {
  projectId?: string;
  q?: string;
}

/** The query key (the API path) of a list of sources. */
export const sourcesKey = ({ projectId, q }: SourceListParams) => {
  const params = new URLSearchParams({ ...(projectId ? { project: projectId } : {}), ...(q ? { q } : {}) });
  return `/sources${params.size ? `?${params}` : ""}`;
};
export const listSources = (p: SourceListParams) => request<SourceListResponse>("GET", sourcesKey(p));

/** The query key (the API path) of one source, at a version or the latest. */
export const sourceKey = (id: string, version = "") => `/sources/${id}${version ? `?version=${version}` : ""}`;
export const getSource = (id: string, version = "") => request<SourceDetailView>("GET", sourceKey(id, version));
export const removeSource = (id: string) => request<OkResponse>("DELETE", `/sources/${id}`);

export const sourceZipUrl = (id: string, version: number) => `/api/sources/${id}/zip?version=${version}`;

/** Where a package's files are served: a source's, or a component's (`kind` "components"). */
export const packageFileUrl = (kind: "sources" | "components", id: string, version: number, path: string, download = false) =>
  `/api/${kind}/${id}/file?version=${version}&path=${encodeURIComponent(path)}${download ? "&download=1" : ""}`;

/** A text file of a package, as text. */
export async function readPackageText(url: string): Promise<string> {
  let res: Response;
  try {
    res = await fetch(url, { credentials: "same-origin" });
  } catch {
    throw new ApiError(0, "Could not reach the server. Check your connection and try again.");
  }
  if (!res.ok) throw new ApiError(res.status, "Could not load this file.");
  return res.text();
}
