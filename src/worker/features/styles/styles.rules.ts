// Pure rules of styles: laying a patch of tokens over the current ones, adding and removing
// guides, the version to restore, reading a base64 picture, and the example frames a style needs before it is used.
import { MIN_EXAMPLE_FRAMES, type StyleAsset, type StyleDoc, exampleFrameCount } from "../../../../shared/domain/style";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** `patch` laid over `base`: objects merge key by key, anything else (arrays too) replaces. */
export function deepMerge(base: unknown, patch: unknown): unknown {
  if (patch === undefined) return base;
  if (!isRecord(patch) || !isRecord(base)) return patch;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(patch)) out[k] = deepMerge(out[k], v);
  return out;
}

/** Guides after removing `remove` ids and adding or replacing guides by id; entries that are not objects, or have no id or body, are skipped. */
export function mergeDocs(current: StyleDoc[], add: unknown, remove: unknown): StyleDoc[] {
  const removed = new Set(Array.isArray(remove) ? remove : []);
  let docs: StyleDoc[] = current.filter((d) => !removed.has(d.id));
  if (Array.isArray(add)) {
    for (const raw of add) {
      if (!isRecord(raw)) continue;
      const id = text(raw.id, 40);
      if (!id || typeof raw.body !== "string") continue;
      const body = raw.body;
      const existing = docs.find((d) => d.id === id);
      if (existing) docs = docs.map((d) => (d.id === id ? { ...d, title: text(raw.title, 80) || d.title, body } : d));
      else docs.push({ id, title: text(raw.title, 80) || id, body });
    }
  }
  return docs;
}

/** The version to restore, as a number, or a 400. */
export function restoreVersionOf(v: unknown): number {
  if (typeof v !== "number") throw fail(400, "Say which version to restore.");
  return v;
}

/** The bytes of a base64 picture, or a 400 when it is not base64. */
export function decodeBase64(data: unknown): Uint8Array {
  try {
    return Uint8Array.from(atob(String(data).replace(/\s+/g, "")), (ch) => ch.charCodeAt(0));
  } catch {
    throw fail(400, "data_base64 is not valid base64.");
  }
}

/**
 * Refuses a style that has fewer than MIN_EXAMPLE_FRAMES example frames: a project may not pick it
 * and it may not be published to the library until its frames are uploaded.
 */
export function requireExampleFrames(name: string, assets: readonly StyleAsset[]): void {
  const have = exampleFrameCount(assets);
  if (have >= MIN_EXAMPLE_FRAMES) return;
  throw fail(
    409,
    `${name} has ${have} of the ${MIN_EXAMPLE_FRAMES} example frames a style needs before it can be used. Upload ${MIN_EXAMPLE_FRAMES - have} more (Examples in the style editor, or get_style_upload_link for a Claude session).`,
  );
}
