// The actions people (dashboard) and Claude (MCP) take on styles: add a library style from
// scratch or as a copy, save from the editor, patch tokens and guides, attach a picture,
// publish a project's copy to the library, and remove a library style. Each writes the
// activity log line its callers wrote before.
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { ASSET_KINDS, MIN_EXAMPLE_FRAMES, exampleFrameCount } from "../../../../shared/domain/style";
import { IMAGE_TYPES, type StoredPicture, putContentAddressed, readPicture } from "../../platform/storage";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { signLink } from "../settings";
import { archiveStyleRow } from "./styles.repo";
import { decodeBase64, deepMerge, mergeDocs, requireExampleFrames, restoreVersionOf } from "./styles.rules";
import { type StyleRow, createStyle, forkStyle, getStyleRow, loadStyle, restoreStyle, saveStyle } from "./styles.service";
import type { LoadedStyle } from "./styles.types";

/** A picture sent inline as base64 through MCP passes through the session's context, so it stays small. */
const MAX_INLINE_BYTES = 1.5 * 1024 * 1024;
/** A picture uploaded with curl through a signed link (get_style_upload_link) never enters the context. */
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ASSET_KIND_IDS = new Set<string>(ASSET_KINDS.map((k) => k.value));

/** A new library style: a copy of `fromStyleId` when given, else `package`. */
export async function addLibraryStyle(
  env: Env,
  input: { name: string; summary: string; fromStyleId: string; package: unknown; note: string },
  actor: Actor,
): Promise<StyleRow> {
  if (!input.name) throw fail(400, "Give the style a name.");
  const style = input.fromStyleId
    ? await forkStyle(env, input.fromStyleId, { scope: "library", name: input.name, summary: input.summary || undefined }, actor)
    : await createStyle(env, { name: input.name, summary: input.summary, scope: "library", package: input.package, note: input.note }, actor);
  await logActivity(env, actor, { action: "created", entityType: "style", entityId: style.id, summary: `Added style ${style.name} to the library` });
  return style;
}

/** Copy a project's edited style into the library under a new name, so other projects can pick it. */
export async function publishStyle(env: Env, idOrSlug: string, name: string, actor: Actor): Promise<StyleRow> {
  if (!name) throw fail(400, "Give the library style a name.");
  const src = await loadStyle(env, idOrSlug);
  requireExampleFrames(src.style.name, src.package.assets);
  const style = await forkStyle(env, idOrSlug, { scope: "library", name }, actor);
  await logActivity(env, actor, { action: "created", entityType: "style", entityId: style.id, summary: `Added style ${style.name} to the library` });
  return style;
}

/** Remove a library style. A project's own copy goes away only with its project. */
export async function archiveLibraryStyle(env: Env, idOrSlug: string, actor: Actor): Promise<void> {
  const style = await getStyleRow(env, idOrSlug);
  if (style.scope !== "library") throw fail(400, "A project's style goes away with the project. Change the project's style instead.");
  await archiveStyleRow(env.DB, style.id, now());
  await logActivity(env, actor, { action: "archived", entityType: "style", entityId: style.id, summary: `Removed style ${style.name} from the library` });
}

/** A save from the style editor: a new version, logged. */
export async function editStyle(
  env: Env,
  idOrSlug: string,
  input: { name?: string; summary?: string; package: unknown; note: string; baseVersion?: number },
  actor: Actor,
): Promise<LoadedStyle> {
  const saved = await saveStyle(env, idOrSlug, input, actor);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "style",
    entityId: saved.style.id,
    projectId: saved.style.project_id,
    summary: `Saved ${saved.style.name} v${saved.version}`,
  });
  return saved;
}

/** update_style: tokens merged into the current ones, guides added, replaced or removed, a new version logged with the note. */
export async function patchStyle(
  env: Env,
  idOrSlug: string,
  patch: { name?: string; summary?: string; tokens?: unknown; docs?: unknown; removeDocs?: unknown; components?: unknown; note: unknown },
  actor: Actor,
): Promise<LoadedStyle> {
  const cur = await loadStyle(env, idOrSlug);
  const pkg = cur.package;
  const docs = mergeDocs(pkg.docs, patch.docs, patch.removeDocs);
  const saved = await saveStyle(
    env,
    cur.style.id,
    {
      name: patch.name,
      summary: patch.summary,
      package: {
        tokens: deepMerge(pkg.tokens, patch.tokens),
        docs,
        assets: pkg.assets,
        components: Array.isArray(patch.components) ? patch.components : pkg.components,
      },
      note: text(patch.note, 300),
      baseVersion: cur.version,
    },
    actor,
  );
  await logActivity(env, actor, {
    action: "saved",
    entityType: "style",
    entityId: saved.style.id,
    projectId: saved.style.project_id,
    summary: `Saved ${saved.style.name} v${saved.version}: ${text(patch.note, 120)}`,
  });
  return saved;
}

export interface StyleAssetAdded {
  asset_id: string;
  style: string;
  version: number;
  /** Example frames the style has now, and how many more it needs before it can be used (0 when ready). */
  frames: number;
  frames_missing: number;
}

/** add_style_asset: a picture sent inline as base64. */
export async function addStyleAsset(
  env: Env,
  idOrSlug: string,
  input: { kind: unknown; caption: unknown; contentType: unknown; dataBase64: unknown },
  actor: Actor,
): Promise<StyleAssetAdded> {
  const bytes = decodeBase64(input.dataBase64);
  if (bytes.length > MAX_INLINE_BYTES) throw fail(413, "An inline image must be at most 1.5 MB. Upload bigger files with get_style_upload_link.");
  return attachStyleAsset(env, idOrSlug, { kind: input.kind, caption: input.caption, contentType: input.contentType, bytes }, actor);
}

/** The signed link get_style_upload_link hands out: two hours, any number of pictures, for one style. */
export const styleUploadLink = (env: Env, origin: string, styleId: string): Promise<string> =>
  signLink(env, { origin, purpose: "style-asset", id: styleId, minutes: 120, path: "style-assets" });

/** A picture POSTed through a signed link from get_style_upload_link. */
export async function uploadStyleAsset(
  env: Env,
  idOrSlug: string,
  input: { kind: unknown; caption: unknown; contentType: unknown; bytes: Uint8Array },
  actor: Actor,
): Promise<StyleAssetAdded> {
  if (input.bytes.length > MAX_UPLOAD_BYTES) throw fail(413, "The image must be at most 8 MB. Export it as JPG or WebP.");
  return attachStyleAsset(env, idOrSlug, input, actor);
}

/** Attach an example frame or reference picture: stored by content hash, then a new version of the style. */
async function attachStyleAsset(
  env: Env,
  idOrSlug: string,
  input: { kind: unknown; caption: unknown; contentType: unknown; bytes: Uint8Array },
  actor: Actor,
): Promise<StyleAssetAdded> {
  const type = text(input.contentType, 40).toLowerCase().split(";")[0].trim();
  const ext = IMAGE_TYPES[type];
  if (!ext) throw fail(415, "content_type must be a PNG, JPG, WebP, GIF or SVG image type.");
  const kind = text(input.kind, 20) || "example";
  if (!ASSET_KIND_IDS.has(kind)) throw fail(400, "kind must be example, reference, character or texture.");
  const caption = text(input.caption, 400);
  if (!caption) throw fail(400, "Caption the image: what it shows and which rule of the style it demonstrates.");
  if (!input.bytes.length) throw fail(413, "The image is empty.");
  const key = await putContentAddressed(env, input.bytes, type, ext);
  const cur = await loadStyle(env, idOrSlug);
  const id = `${kind}-${cur.package.assets.length + 1}-${key.slice(7, 13)}`;
  const assets = [...cur.package.assets, { id, kind, key, contentType: type, size: input.bytes.length, caption }];
  const saved = await saveStyle(env, cur.style.id, { package: { ...cur.package, assets }, note: `Added ${kind} image`, baseVersion: cur.version }, actor);
  const frames = exampleFrameCount(saved.package.assets);
  return { asset_id: id, style: saved.style.id, version: saved.version, frames, frames_missing: Math.max(0, MIN_EXAMPLE_FRAMES - frames) };
}

/** One example frame or reference of a style, read from storage, with the caption a tool shows above it. */
export async function readStyleAsset(
  env: Env,
  input: { style: string; assetId: unknown },
): Promise<{ caption: string; contentType: string; picture: StoredPicture }> {
  const loaded = await loadStyle(env, input.style);
  const asset = loaded.package.assets.find((x) => x.id === input.assetId);
  if (!asset) throw fail(404, "That asset is not in this style.");
  const picture = await readPicture(env, asset.key, asset.contentType);
  if (!picture) throw fail(404, "The file for that asset is missing from storage.");
  return { caption: `${asset.kind}: ${asset.caption}`, contentType: asset.contentType, picture };
}

/**
 * restore_style: an older version brought back as a new one, with the activity line. (The
 * dashboard's restore, restoreStyle, writes none: that is how it has always been.)
 */
export async function restoreStyleVersion(env: Env, input: { style: string; version: unknown }, actor: Actor): Promise<LoadedStyle> {
  const version = restoreVersionOf(input.version);
  const saved = await restoreStyle(env, { style: input.style, version }, actor);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "style",
    entityId: saved.style.id,
    projectId: saved.style.project_id ?? null,
    summary: `Restored ${saved.style.name} to version ${version}`,
  });
  return saved;
}
