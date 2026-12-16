// Google Drive as file storage for the sound library. The files were uploaded by
// `soundlib drive-sync` on the library PC with an OAuth client of its own; the
// Configuration page holds that client and its refresh token as one value
// (client_id|client_secret|refresh_token), the `credential` every function here takes
// (settings' driveCredential() reads it). Files stay private in the owner's
// Drive: the Worker fetches them and passes the bytes through.
//
// The team's audio folder: everything lives under one Drive folder, "VideosFactory"
// (library = the playable MP3s, archives = the original packs, uploads = files people add).
// The key's scope (drive.file) already limits the Worker to files its own OAuth client
// created; on top of that, every read, listing and upload here checks that the file or
// folder sits inside that one folder tree, so nothing else in the Drive can be reached.

import { fail } from "../platform/errors";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";

interface Cached {
  value: string;
  token: string;
  expires: number;
}
// One access token per isolate, renewed a few minutes before Google's hour is up.
let cached: Cached | null = null;

async function driveToken(credential: string, force = false): Promise<string> {
  if (!force && cached && cached.value === credential && cached.expires > Date.now() + 180_000) return cached.token;
  const [clientId, clientSecret, refreshToken] = credential.split("|");
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: refreshToken, grant_type: "refresh_token" }),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) {
    cached = null;
    throw fail(
      502,
      `Google Drive refused the saved key (${body.error ?? res.status}). On the library PC run \`uv run soundlib drive-auth\`, then paste the new value on Settings, Configuration.`,
    );
  }
  cached = { value: credential, token: body.access_token, expires: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return cached.token;
}

export const ROOT_FOLDER = "VideosFactory";
export const LIBRARY_FOLDER = "library";
export const UPLOADS_FOLDER = "uploads";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_ID = /^[A-Za-z0-9_-]{10,200}$/;

/** A call to the Drive API with the saved key; retries once with a fresh token on 401. */
async function driveApi(credential: string, path: string, init: RequestInit = {}, base = API): Promise<Response> {
  const go = async (token: string) =>
    fetch(`${base}${path}`, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), authorization: `Bearer ${token}` } });
  let res = await go(await driveToken(credential));
  if (res.status === 401) res = await go(await driveToken(credential, true));
  return res;
}

export interface FolderTree {
  root: string;
  /** folder id -> { name, parent } for the root and every folder below it */
  folders: Map<string, { name: string; parent: string | null }>;
  at: number;
}
// The tree of the Drive account the credential opens, cached per isolate.
let tree: (FolderTree & { credential: string }) | null = null;
const TREE_TTL = 10 * 60_000;

/** The team folder and every folder inside it. Cached per isolate for ten minutes. */
export async function folderTree(credential: string, fresh = false): Promise<FolderTree> {
  if (!fresh && tree && tree.credential === credential && Date.now() - tree.at < TREE_TTL) return tree;
  const all: { id: string; name: string; parents?: string[] }[] = [];
  let pageToken = "";
  do {
    const q = new URLSearchParams({ q: `mimeType = '${FOLDER_MIME}' and trashed = false`, pageSize: "1000", fields: "nextPageToken,files(id,name,parents)" });
    if (pageToken) q.set("pageToken", pageToken);
    const res = await driveApi(credential, `/files?${q}`);
    if (!res.ok) throw fail(502, `Google Drive answered ${res.status} while listing folders.`);
    const body = (await res.json()) as { nextPageToken?: string; files?: { id: string; name: string; parents?: string[] }[] };
    all.push(...(body.files ?? []));
    pageToken = body.nextPageToken ?? "";
  } while (pageToken);
  const roots = all.filter((f) => f.name === ROOT_FOLDER && !all.some((p) => p.id === f.parents?.[0]));
  if (!roots.length) throw fail(503, `The "${ROOT_FOLDER}" folder is not in Google Drive yet. Run \`uv run soundlib drive-sync\` on the library PC once.`);
  const root = roots[0].id;
  const folders = new Map<string, { name: string; parent: string | null }>([[root, { name: ROOT_FOLDER, parent: null }]]);
  // Walk down from the root; folders outside it are never added.
  let grew = true;
  while (grew) {
    grew = false;
    for (const f of all) {
      const parent = f.parents?.[0];
      if (!folders.has(f.id) && parent && folders.has(parent)) {
        folders.set(f.id, { name: f.name, parent });
        grew = true;
      }
    }
  }
  tree = { root, folders, at: Date.now(), credential };
  return tree;
}

/** The id of a direct subfolder of the team folder, created when missing. */
export async function teamFolder(credential: string, name: string): Promise<string> {
  const t = await folderTree(credential);
  for (const [id, f] of t.folders) if (f.parent === t.root && f.name === name) return id;
  const res = await driveApi(credential, "/files?fields=id", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [t.root] }),
  });
  if (!res.ok) throw fail(502, `Google Drive answered ${res.status} while creating the ${name} folder.`);
  const { id } = (await res.json()) as { id: string };
  t.folders.set(id, { name, parent: t.root });
  return id;
}

/** "VideosFactory/archives/pack" for a folder id inside the tree. */
export function folderPath(t: FolderTree, id: string): string {
  const parts: string[] = [];
  for (let cur: string | null = id; cur && parts.length < 20; cur = t.folders.get(cur)?.parent ?? null) parts.unshift(t.folders.get(cur)?.name ?? "?");
  return parts.join("/");
}

export interface DriveItem {
  id: string;
  name: string;
  mimeType: string;
  size: number | null;
  modifiedTime: string;
  folder: boolean;
}

const known = new Map<string, number>(); // file id -> time it was checked to be inside the tree
const KNOWN_TTL = 30 * 60_000;

/** Throws 403 unless the file sits inside the team folder. Returns its metadata. */
export async function assertInTeamFolder(credential: string, fileId: string): Promise<{ name: string; mimeType: string; size: number | null; parent: string }> {
  if (!DRIVE_ID.test(fileId)) throw fail(400, "That is not a Google Drive file id.");
  const res = await driveApi(credential, `/files/${encodeURIComponent(fileId)}?fields=name,mimeType,size,parents,trashed`);
  if (res.status === 404) throw fail(404, "That file is not in the team's audio folder.");
  if (!res.ok) throw fail(502, `Google Drive answered ${res.status} for this file.`);
  const meta = (await res.json()) as { name: string; mimeType: string; size?: string; parents?: string[]; trashed?: boolean };
  const parent = meta.parents?.[0] ?? "";
  let t = await folderTree(credential);
  if (!t.folders.has(parent)) t = await folderTree(credential, true);
  if (meta.trashed || !t.folders.has(parent)) throw fail(403, "Only files inside the team's audio folder can be opened.");
  known.set(fileId, Date.now());
  return { name: meta.name, mimeType: meta.mimeType, size: meta.size ? Number(meta.size) : null, parent };
}

/** One page of a folder inside the team folder: subfolders first, then files. */
export async function listTeamFolder(
  credential: string,
  listing: { folderId: string | null; pageToken?: string; search?: string },
): Promise<{ folder: { id: string; path: string }; items: DriveItem[]; nextPageToken: string | null }> {
  const { folderId, pageToken = "", search = "" } = listing;
  let t = await folderTree(credential);
  const id = folderId || t.root;
  if (!t.folders.has(id)) t = await folderTree(credential, true);
  if (!t.folders.has(id)) throw fail(403, "Only folders inside the team's audio folder can be listed.");
  const words = search.replace(/['\\]/g, " ").trim();
  const q = new URLSearchParams({
    q: `'${id}' in parents and trashed = false${words ? ` and name contains '${words}'` : ""}`,
    pageSize: "200",
    orderBy: "folder,name",
    fields: "nextPageToken,files(id,name,mimeType,size,modifiedTime)",
  });
  if (pageToken) q.set("pageToken", pageToken);
  const res = await driveApi(credential, `/files?${q}`);
  if (!res.ok) throw fail(502, `Google Drive answered ${res.status} while listing the folder.`);
  const body = (await res.json()) as { nextPageToken?: string; files?: { id: string; name: string; mimeType: string; size?: string; modifiedTime: string }[] };
  const items = (body.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    size: f.size ? Number(f.size) : null,
    modifiedTime: f.modifiedTime,
    folder: f.mimeType === FOLDER_MIME,
  }));
  for (const f of items) if (f.folder && !t.folders.has(f.id)) t.folders.set(f.id, { name: f.name, parent: id });
  for (const f of items) if (!f.folder) known.set(f.id, Date.now());
  return { folder: { id, path: folderPath(t, id) }, items, nextPageToken: body.nextPageToken ?? null };
}

/** A file to upload into a folder of the team folder. */
export interface DriveUpload {
  folderId: string;
  name: string;
  body: ReadableStream | ArrayBuffer;
  size: number;
  contentType: string;
}

/** Upload a file into a folder of the team folder. Drive's resumable upload, sent in one
 * streamed PUT, so a large file never sits in the Worker's memory (about 128 MB). */
export async function uploadToTeamFolder(credential: string, upload: DriveUpload): Promise<{ id: string; name: string; size: number }> {
  const { folderId, name, body, size, contentType } = upload;
  let t = await folderTree(credential);
  if (!t.folders.has(folderId)) t = await folderTree(credential, true);
  if (!t.folders.has(folderId)) throw fail(403, "Files can only be uploaded into the team's audio folder.");
  const start = await driveApi(
    credential,
    "/files?uploadType=resumable&fields=id,name,size",
    {
      method: "POST",
      headers: { "content-type": "application/json; charset=UTF-8", "x-upload-content-type": contentType, "x-upload-content-length": String(size) },
      body: JSON.stringify({ name, parents: [folderId] }),
    },
    UPLOAD,
  );
  const session = start.headers.get("location");
  if (!start.ok || !session) throw fail(502, `Google Drive refused the upload (${start.status}).`);
  let data: BodyInit = body;
  if (body instanceof ReadableStream) {
    const { readable, writable } = new FixedLengthStream(size);
    void body.pipeTo(writable).catch(() => null); // a broken pipe shows up as a failed PUT
    data = readable;
  }
  const res = await fetch(session, { method: "PUT", headers: { "content-type": contentType, "content-length": String(size) }, body: data });
  if (!res.ok) throw fail(502, `Google Drive refused the upload (${res.status}).`);
  const f = (await res.json()) as { id: string; name: string; size?: string };
  known.set(f.id, Date.now());
  return { id: f.id, name: f.name, size: Number(f.size ?? size) };
}

/** Fetch a Drive file's bytes, forwarding a Range header so players can seek. Only files inside the team folder. */
export async function driveFile(credential: string, fileId: string, range: string | null): Promise<Response> {
  const seen = known.get(fileId);
  if (!seen || Date.now() - seen > KNOWN_TTL) await assertInTeamFolder(credential, fileId);
  const get = async (token: string) =>
    fetch(`${API}/files/${encodeURIComponent(fileId)}?alt=media`, {
      headers: { authorization: `Bearer ${token}`, ...(range ? { range } : {}) },
    });
  let res = await get(await driveToken(credential));
  if (res.status === 401) res = await get(await driveToken(credential, true));
  if (res.status === 404) throw fail(404, "The file for this sound is missing from Google Drive.");
  if (!res.ok && res.status !== 206) throw fail(502, `Google Drive answered ${res.status} for this sound's file.`);
  return res;
}

/**
 * A Drive file's MD5, as Google keeps it. Empty when the file cannot be read, or when there is no
 * credential (Drive is not connected). Used to tell whether two files are the same.
 */
export async function driveMd5(credential: string | null, fileId: string): Promise<string> {
  if (!credential) return "";
  const get = async (token: string) =>
    fetch(`${API}/files/${encodeURIComponent(fileId)}?fields=md5Checksum`, { headers: { authorization: `Bearer ${token}` } });
  try {
    await assertInTeamFolder(credential, fileId);
    let res = await get(await driveToken(credential));
    if (res.status === 401) res = await get(await driveToken(credential, true));
    if (!res.ok) return "";
    return String(((await res.json()) as { md5Checksum?: string }).md5Checksum ?? "").toLowerCase();
  } catch {
    return "";
  }
}

/** The Configuration page's Test button: can we reach Drive with this value? */
export async function testDrive(credential: string): Promise<string> {
  const token = await driveToken(credential, true);
  const res = await fetch(`${API}/about?fields=user(emailAddress),storageQuota(limit,usage)`, { headers: { authorization: `Bearer ${token}` } });
  if (!res.ok) throw fail(502, `Google Drive answered ${res.status}.`);
  const about = (await res.json()) as { user?: { emailAddress?: string }; storageQuota?: { limit?: string; usage?: string } };
  const q = about.storageQuota;
  const free = q?.limit ? ((Number(q.limit) - Number(q.usage ?? 0)) / 1e12).toFixed(2) : null;
  return `Connected to ${about.user?.emailAddress ?? "the Drive account"}${free ? `, ${free} TB free` : ""}.`;
}
