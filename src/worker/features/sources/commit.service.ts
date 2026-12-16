// Saving a version of a source package: save-source.mjs sends the manifest, uploads each blob
// storage does not have yet, and sends the manifest again. Code and text are stored under their
// hash; media is matched to the sound library, the image library or the voiceover, and pointed at.
import type { SourceCommitResult } from "../../../../shared/contracts/sources";
import { sha256Hex } from "../../platform/crypto";
import { parseJson } from "../../platform/db";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { listVoiceoverFiles } from "../media";
import { matchLibrary, storedBlobs } from "./library.service";
import { type SourceRow, insertBlob, insertVersionAndBump } from "./sources.repo";
import { SHA, type SourceFile, blobKey, cleanPath, fileMark, hexOf, imageSlugOf, mediaKind } from "./sources.rules";
import { getSourceRow, getVersionRow } from "./sources.service";

const MAX_FILES = 600;
const MAX_FILE = 30 * 1024 * 1024;
const MAX_TOTAL = 300 * 1024 * 1024;

type CommitResult = SourceCommitResult;

/** Store one file of a package under its hash. The body must hash to `sha`. */
export async function putBlob(env: Env, sha: string, request: Request): Promise<{ size: number }> {
  if (!SHA.test(sha)) throw fail(400, "The blob name must be the file's SHA-256 in lowercase hex.");
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_FILE) throw fail(413, "One file of a source package can be up to 30 MB. Leave renders and raw takes out.");
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_FILE) throw fail(413, "One file of a source package can be up to 30 MB. Leave renders and raw takes out.");
  if ((await sha256Hex(bytes)) !== sha) throw fail(400, "The uploaded bytes do not match the hash in the link. Send the file unchanged.");
  await env.ASSETS_BUCKET.put(blobKey(sha), bytes);
  await insertBlob(env.DB, sha, bytes.byteLength, now());
  return { size: bytes.byteLength };
}

interface WantedFile {
  path: string;
  sha256: string;
  size: number;
  md5: string;
  /** The library image the file is, by slug, when the manifest names one. */
  image: string;
}

/** Read and check the manifest's file list: usable paths, no duplicates, hashes and sizes, a SOURCE.md. */
export function readSourceManifest(input: Record<string, unknown>): WantedFile[] {
  const list = Array.isArray(input.files) ? input.files : [];
  if (!list.length) throw fail(400, "The manifest lists no files.");
  if (list.length > MAX_FILES) throw fail(413, `A source package can hold up to ${MAX_FILES} files. Leave out renders, stills and node_modules.`);
  const seen = new Set<string>();
  const wanted = list.map((raw) => {
    const f = (raw ?? {}) as Record<string, unknown>;
    const path = cleanPath(f.path);
    if (seen.has(path.toLowerCase())) throw fail(400, `The manifest lists ${path} twice.`);
    seen.add(path.toLowerCase());
    const sha = typeof f.sha256 === "string" ? f.sha256.toLowerCase() : "";
    if (!SHA.test(sha)) throw fail(400, `${path}: sha256 must be 64 hex characters.`);
    const size = typeof f.size === "number" && f.size >= 0 ? Math.round(f.size) : -1;
    if (size < 0 || size > MAX_FILE) throw fail(413, `${path}: a file can be up to 30 MB.`);
    return { path, sha256: sha, size, md5: typeof f.md5 === "string" ? f.md5.toLowerCase() : "", image: imageSlugOf(path, f.image) };
  });
  if (!wanted.some((f) => f.path.split("/").pop() === "SOURCE.md"))
    throw fail(400, "The package has no SOURCE.md. Write it first: the Video source skill says what goes in it.");
  return wanted;
}

type Voice = { id: string; key: string; md5: string; size: number };

/**
 * Voiceovers have no hash in their key, so they are matched by MD5 and size: the one named on the
 * link, then the project's latest ones.
 */
async function loadVoices(env: Env, source: SourceRow, voiceoverId: string): Promise<Voice[]> {
  const rows = await listVoiceoverFiles(env, { voiceoverId, projectId: source.project_id });
  const out: Voice[] = [];
  for (const vo of rows) {
    const head = await env.ASSETS_BUCKET.head(vo.file_key);
    if (head) out.push({ id: vo.id, key: vo.file_key, md5: hexOf(head.checksums?.md5), size: head.size });
  }
  return out;
}

interface Placed {
  files: SourceFile[];
  missing: Set<string>;
  reused: string[];
  unlinked: string[];
}

/** Decide for each file: a library pointer, the voiceover, unlinked media, or a stored blob (missing until uploaded). */
async function placeFiles(env: Env, source: SourceRow, wanted: WantedFile[], voiceoverId: string): Promise<Placed> {
  const have = await storedBlobs(env, [...new Set(wanted.map((f) => f.sha256))]);
  // A package points at the libraries; it never copies them.
  const lib = await matchLibrary(env, wanted);
  // Read only when some audio file is in no library.
  let voices: Voice[] | null = null;
  const placed: Placed = { files: [], missing: new Set<string>(), reused: [], unlinked: [] };
  for (const f of wanted) {
    const kind = mediaKind(f.path);
    const base = { path: f.path, sha256: f.sha256, size: f.size, ...(kind && f.md5 ? { md5: f.md5 } : {}) };
    const hit = lib.get(f.sha256);
    if (hit) {
      placed.files.push({ ...base, ...hit });
      placed.reused.push(`${f.path} = library ${hit.origin.replace(":", " ")}`);
      continue;
    }
    if (kind === "audio" && f.md5) {
      voices ??= await loadVoices(env, source, voiceoverId);
      const voice = voices.find((v) => v.md5 && v.md5 === f.md5 && v.size === f.size);
      if (voice) {
        placed.files.push({ ...base, key: voice.key, origin: `voiceover:${voice.id}` });
        placed.reused.push(`${f.path} = voiceover ${voice.id}`);
        continue;
      }
    }
    if (kind) {
      // Media in no library: the package keeps its name and hash, never its bytes.
      placed.files.push({ ...base, key: "", origin: "unlinked" });
      placed.unlinked.push(f.path);
      continue;
    }
    if (!have.has(f.sha256)) placed.missing.add(f.sha256);
    placed.files.push({ ...base, key: blobKey(f.sha256), origin: "blob" });
  }
  return placed;
}

/** SOURCE.md is kept in the row too, so it can be searched and shown without a fetch. */
async function readDocs(env: Env, files: SourceFile[]): Promise<string> {
  const docFile = files.filter((f) => f.path.split("/").pop() === "SOURCE.md").sort((a, b) => a.path.length - b.path.length)[0];
  const docObj = await env.ASSETS_BUCKET.get(docFile.key);
  const docs = docObj ? (await docObj.text()).slice(0, 60000) : "";
  if (docs.trim().length < 200) throw fail(400, "SOURCE.md is nearly empty. Fill in every section the Video source skill lists, then save again.");
  return docs;
}

/**
 * Save a new version from a manifest. Answers with the hashes still missing
 * until every file is in storage; the caller uploads those and asks again.
 */
async function commitVersion(env: Env, commit: { sourceId: string; input: Record<string, unknown>; voiceoverId: string }, actor: Actor): Promise<CommitResult> {
  const { input, voiceoverId } = commit;
  const source = await getSourceRow(env, commit.sourceId);
  const wanted = readSourceManifest(input);
  const { files, missing, reused, unlinked } = await placeFiles(env, source, wanted, voiceoverId);
  // Only code and text are stored, so only they count toward the package's size.
  const total = files.filter((f) => f.origin === "blob").reduce((n, f) => n + f.size, 0);
  if (total > MAX_TOTAL) throw fail(413, "The package is over 300 MB of code and text. A source holds no renders, takes or media.");
  if (missing.size) return { ok: false, missing: [...missing] };

  const docs = await readDocs(env, files);
  const previous = source.current_version ? await getVersionRow(env, source.id, source.current_version) : null;
  const before = new Set(parseJson<SourceFile[]>(previous?.files_json, []).map(fileMark));
  if (previous && before.size === files.length && files.every((f) => before.has(fileMark(f))))
    return { ok: true, missing: [], version: source.current_version, files: files.length, size: total, newBytes: 0, reused, unlinked };

  const meta = input.meta && typeof input.meta === "object" && !Array.isArray(input.meta) ? (input.meta as Record<string, unknown>) : {};
  const metaJson = JSON.stringify(meta);
  if (metaJson.length > 40000) throw fail(413, "The manifest's meta block is over 40 KB.");
  const version = source.current_version + 1;
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  await insertVersionAndBump(env.DB, {
    sourceId: source.id,
    version,
    note: text(input.note, 400),
    docs,
    metaJson,
    filesJson: JSON.stringify(files),
    fileCount: files.length,
    size: total,
    createdBy: actor.id,
    at: now(),
  });
  const newBytes = files.filter((f) => f.origin === "blob" && !before.has(fileMark(f))).reduce((n, f) => n + f.size, 0);
  return { ok: true, missing: [], version, files: files.length, size: total, newBytes, reused, unlinked };
}

/**
 * POST /api/dl/sources/:id/commit: the save script's manifest, on the signed link. The session that
 * registered the package is the actor. The body is read only once the package is known, so an
 * unknown package answers 404 first. Returns the result and the components the manifest's meta
 * names (read from their stamps by save-source.mjs), which the components feature records as used.
 */
export async function saveSourceFromLink(
  env: Env,
  input: { id: string; readManifest: () => Promise<Record<string, unknown>>; voiceoverId: string },
): Promise<{ result: CommitResult; sourceId: string; componentsUsed: unknown }> {
  const source = await getSourceRow(env, input.id);
  const actor: Actor = { kind: "claude", id: source.created_by, name: source.created_by_name ?? "Claude" };
  const manifest = await input.readManifest();
  const result = await commitVersion(env, { sourceId: source.id, input: manifest, voiceoverId: input.voiceoverId }, actor);
  if (result.ok && result.newBytes !== 0)
    await logActivity(env, actor, {
      action: "saved",
      entityType: "source",
      entityId: source.id,
      projectId: source.project_id,
      summary: `Saved the source of ${source.title} (v${result.version}, ${result.files} files)`,
    });
  const meta = manifest.meta;
  return { result, sourceId: source.id, componentsUsed: meta && typeof meta === "object" && "components" in meta ? meta.components : undefined };
}
