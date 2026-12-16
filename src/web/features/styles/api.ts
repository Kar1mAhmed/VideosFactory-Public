// The styles feature's calls: the library, one style with its versions, saving a new version,
// restoring, copying a project's style into the library and removing a library style. The only
// place a styles URL is written. Query keys are the API paths.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { StyleCreatedResponse, StyleDetailView, StyleListResponse, StyleSaveInput } from "../../../../shared/contracts/styles";
import { request } from "../../lib/http";

export const STYLES_KEY = "/styles";
export const styleKey = (id: string) => `/styles/${id}`;

export const listStyles = () => request<StyleListResponse>("GET", STYLES_KEY).then((r) => r.styles);
export const getStyle = (id: string) => request<StyleDetailView>("GET", styleKey(id));
export const saveStyle = (id: string, input: StyleSaveInput) => request<StyleDetailView>("PUT", styleKey(id), input);
export const restoreStyle = (id: string, version: number) => request<StyleDetailView>("POST", `/styles/${id}/restore`, { version });
/** Copies a project's style into the library under a new name. */
export const publishStyle = (id: string, name: string) => request<StyleCreatedResponse>("POST", `/styles/${id}/publish`, { name });
/** Takes a library style out of the library (projects keep their copies). */
export const archiveStyle = (id: string) => request<OkResponse>("DELETE", styleKey(id));
