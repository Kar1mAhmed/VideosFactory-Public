// Saving a version of a component: save-component.mjs sends the manifest, uploads the blobs
// storage lacks and the preview picture, and sends the manifest again. Code and text are stored
// under their hash (shared with source packages); media must already be in a library.
import type { ComponentCommitResult, ComponentCommitView } from "../../../../shared/contracts/components";
import { sha256Hex } from "../../platform/crypto";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { SHA, type SourceFile, blobKey, cleanPath, fileMark, imageSlugOf, matchLibrary, mediaKind, storedBlobs } from "../sources";
import { type ComponentRow, insertComponentVersionAndBump, setComponentPreview } from "./components.repo";
import { componentDirs, getComponentRow, getComponentVersionRow } from "./components.service";

const MAX_FILES = 80;
const MAX_TEXT = 2 * 1024 * 1024;
const MAX_TOTAL = 10 * 1024 * 1024;
const MAX_PREVIEW = 1.5 * 1024 * 1024;
const PREVIEW_TYPES: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

type ComponentCommit = ComponentCommitResult;

interface WantedFile {
  path: string;
  sha256: string;
  size: number;
  md5: string;
  /** The library image the file is, by slug, when the manifest names one. */
  image: string;
}

/** Read and check the manifest's file list: only the component's own folders, an entry file and a COMPONENT.md. */
export function readComponentManifest(slug: string, input: Record<string, unknown>): { wanted: WantedFile[]; docPath: string } {
  const dirs = componentDirs(slug);
  const list = Array.isArray(input.files) ? input.files : [];
  if (!list.length) throw fail(400, "The manifest lists no files.");
  if (list.length > MAX_FILES) throw fail(413, `A component can hold up to ${MAX_FILES} files. One this large is a video, not a piece: split it.`);
  const seen = new Set<string>();
  const wanted = list.map((raw) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const path = cleanPath(f.path);
    if (!path.startsWith(dirs.src) && !path.startsWith(dirs.pub))
      throw fail(400, `${path}: a component's files live in ${dirs.src} (code) or ${dirs.pub} (media). Anything else belongs to a video or to the repo.`);
    if (seen.has(path.toLowerCase())) throw fail(400, `The manifest lists ${path} twice.`);
    seen.add(path.toLowerCase());
    const sha = typeof f.sha256 === "string" ? f.sha256.toLowerCase() : "";
    if (!SHA.test(sha)) throw fail(400, `${path}: sha256 must be 64 hex characters.`);
    const size = typeof f.size === "number" && f.size >= 0 ? Math.round(f.size) : -1;
    if (size < 0) throw fail(400, `${path}: size is missing.`);
    if (!mediaKind(path) && size > MAX_TEXT) throw fail(413, `${path}: a code or text file of a component can be up to 2 MB.`);
    return { path, sha256: sha, size, md5: typeof f.md5 === "string" ? f.md5.toLowerCase() : "", image: imageSlugOf(path, f.image) };
  });
  const docPath = `${dirs.src}COMPONENT.md`;
  if (!wanted.some((f) => f.path === docPath)) throw fail(400, `${docPath} is missing. Write it first: the Components skill lists its sections.`);
  if (!wanted.some((f) => /^index\.(tsx?|jsx?|mjs)$/.test(f.path.slice(dirs.src.length))))
    throw fail(400, `${dirs.src} has no index file. A component has one entry file (index.tsx or index.ts) that exports everything a video imports.`);
  return { wanted, docPath };
}

/** Media as library pointers, code and text as blobs (missing until uploaded). Media in no library stops the save. */
async function placeFiles(env: Env, wanted: WantedFile[]): Promise<{ files: SourceFile[]; missing: Set<string>; pointers: string[] }> {
  const have = await storedBlobs(env, [...new Set(wanted.filter((f) => !mediaKind(f.path)).map((f) => f.sha256))]);
  const media = wanted.filter((f) => mediaKind(f.path));
  const lib = await matchLibrary(env, media);
  // Another session must be able to fetch every file, so media that is in no library stops the save.
  const loose = media.filter((f) => !lib.has(f.sha256));
  if (loose.length)
    throw fail(
      400,
      `These media files are in no library, so another session could not fetch them: ${loose.map((f) => f.path).join(", ")}. Add a sound unchanged with add_sound; record a picture with add_image and name its slug in the images.json beside it. Then save again. A component stores code and text only.`,
    );
  const files: SourceFile[] = [];
  const missing = new Set<string>();
  const pointers: string[] = [];
  for (const f of wanted) {
    const hit = lib.get(f.sha256);
    if (hit) {
      files.push({ path: f.path, sha256: f.sha256, size: f.size, ...(f.md5 ? { md5: f.md5 } : {}), ...hit });
      pointers.push(`${f.path} = library ${hit.origin.replace(":", " ")}`);
      continue;
    }
    if (!have.has(f.sha256)) missing.add(f.sha256);
    files.push({ path: f.path, sha256: f.sha256, size: f.size, key: blobKey(f.sha256), origin: "blob" });
  }
  return { files, missing, pointers };
}

/** COMPONENT.md is kept in the row too, so it can be searched and shown without a fetch. */
async function readDocs(env: Env, wanted: WantedFile[], docPath: string): Promise<string> {
  const doc = wanted.find((f) => f.path === docPath);
  const docObj = doc ? await env.ASSETS_BUCKET.get(blobKey(doc.sha256)) : null;
  const docs = docObj ? (await docObj.text()).slice(0, 40000) : "";
  if (docs.trim().length < 200) throw fail(400, "COMPONENT.md is nearly empty. Fill in every section the Components skill lists, then save again.");
  return docs;
}

/**
 * Save a new version from a manifest. Answers with the hashes still missing
 * until every file is in storage; the caller uploads those and asks again.
 */
async function commitComponentVersion(env: Env, ref: string, input: Record<string, unknown>, actor: Actor): Promise<ComponentCommit> {
  const row = await getComponentRow(env, ref);
  const { wanted, docPath } = readComponentManifest(row.slug, input);
  const { files, missing, pointers } = await placeFiles(env, wanted);
  const total = files.filter((f) => f.origin === "blob").reduce((n, f) => n + f.size, 0);
  if (total > MAX_TOTAL) throw fail(413, "The component is over 10 MB of code and text. Leave generated data and renders out.");
  if (missing.size) return { ok: false, missing: [...missing] };

  const docs = await readDocs(env, wanted, docPath);
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  const previous = row.current_version ? await getComponentVersionRow(env, row.id, row.current_version) : null;
  const before = new Set(parseJson<SourceFile[]>(previous?.files_json, []).map(fileMark));
  if (previous && before.size === files.length && files.every((f) => before.has(fileMark(f))))
    return { ok: true, missing: [], version: row.current_version, files: files.length, size: total, changed: false, pointers };

  const meta = input.meta && typeof input.meta === "object" && !Array.isArray(input.meta) ? (input.meta as Record<string, unknown>) : {};
  const metaJson = JSON.stringify(meta);
  if (metaJson.length > 20000) throw fail(413, "The manifest's meta block is over 20 KB.");
  const note = text(input.note, 400);
  if (previous && note.length < 10) throw fail(400, "Say what this version changes and whether videos on the older version need to do anything: pass --note.");
  const version = row.current_version + 1;
  await insertComponentVersionAndBump(env.DB, {
    componentId: row.id,
    version,
    note,
    docs,
    metaJson,
    filesJson: JSON.stringify(files),
    fileCount: files.length,
    size: total,
    createdBy: actor.id,
    at: now(),
  });
  return { ok: true, missing: [], version, files: files.length, size: total, changed: true, pointers };
}

/**
 * POST /api/dl/components/:id/commit: the save script's manifest, on the signed link. The session
 * that registered the component is the actor; a changed version is logged. The body is read only
 * once the component is known, so an unknown component answers 404 first.
 */
export async function saveComponentFromLink(env: Env, ref: string, readManifest: () => Promise<Record<string, unknown>>): Promise<ComponentCommitView> {
  const row: ComponentRow = await getComponentRow(env, ref);
  const actor: Actor = { kind: "claude", id: row.created_by, name: row.created_by_name ?? "Claude" };
  const result = await commitComponentVersion(env, row.id, await readManifest(), actor);
  if (result.ok && result.changed)
    await logActivity(env, actor, {
      action: "saved",
      entityType: "component",
      entityId: row.id,
      projectId: row.project_id,
      summary: `Saved the component ${row.name} (v${result.version}, ${result.files} files)`,
    });
  return { ...result, id: row.id, slug: row.slug };
}

/** The picture a session or a person looks at to judge the piece without fetching it. */
export async function putComponentPreview(env: Env, ref: string, request: Request): Promise<{ size: number }> {
  const row = await getComponentRow(env, ref);
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const ext = PREVIEW_TYPES[type];
  if (!ext) throw fail(415, "A preview is a PNG, JPG or WebP image.");
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) throw fail(400, "The preview file is empty.");
  if (bytes.byteLength > MAX_PREVIEW) throw fail(413, "A preview can be up to 1.5 MB. Scale it down (1080 px wide is plenty) or save it as JPG or WebP.");
  const key = `components/previews/${row.id}/${await sha256Hex(bytes)}.${ext}`;
  await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType: type } });
  await setComponentPreview(env.DB, row.id, key, type, now());
  return { size: bytes.byteLength };
}
