// The HTTP answers of component files: one file of a version (served the way source package
// files are) and the preview picture. Kept apart from the service because they build Responses.
import type { Env } from "../../platform/env";
import { serveMediaFile } from "../../platform/storage";
import { serveSourceFile } from "../sources";
import { findComponentFile, getComponentRow, loadComponent } from "./components.service";

/** One file of a version of a component, found by its path or name. */
export async function serveComponentFileAt(env: Env, ref: string, version: unknown, path: string, download: boolean): Promise<Response> {
  const loaded = await loadComponent(env, ref, version);
  return serveSourceFile(env, findComponentFile(loaded, path), download);
}

/** The preview picture, shown inline. */
export async function serveComponentPreview(env: Env, ref: string, request: Request): Promise<Response> {
  const row = await getComponentRow(env, ref);
  return serveMediaFile(env, request, { key: row.preview_key, contentType: row.preview_type, name: `${row.slug}-preview`, download: false });
}
