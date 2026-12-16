// Playing and downloading a file of the team's audio folder in Google Drive: the bytes come
// from Drive (integrations/gdrive.ts, which refuses anything outside the folder) and are passed
// through with Range, so players can seek.
import { driveFile } from "../../integrations/gdrive";
import type { Env } from "../../platform/env";
import { driveCredential } from "../settings";
import { audioFolderFile } from "./audio-folder.service";

/** Stream one file of the folder, passing Range through so players can seek. */
export async function serveFolderFile(env: Env, fileId: string, request: Request, download: boolean): Promise<Response> {
  const meta = await audioFolderFile(env, fileId);
  const res = await driveFile(await driveCredential(env), fileId, request.headers.get("range"));
  const safe = meta.name.replace(/["\\\r\n]/g, "_");
  const headers = new Headers({
    "content-type": meta.mimeType && !meta.mimeType.startsWith("application/vnd.google-apps") ? meta.mimeType : "application/octet-stream",
    "accept-ranges": "bytes",
    "cache-control": "private, max-age=3600",
    "x-content-type-options": "nosniff",
    // The type is whatever Drive stored. Should a page or an SVG ever sit in the folder, opening it
    // inline must not run script on the dashboard's own address.
    "content-security-policy": "sandbox; default-src 'none'; media-src 'self'",
    "content-disposition": `${download ? "attachment" : "inline"}; filename="${safe}"; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
  });
  for (const h of ["content-length", "content-range"]) {
    const v = res.headers.get(h);
    if (v) headers.set(h, v);
  }
  return new Response(res.body, { status: res.status === 206 ? 206 : 200, headers });
}
