// Uploads a source package or a component the way scripts/save-source.mjs and
// scripts/save-component.mjs do: send the manifest, upload the blobs it asks for,
// send the manifest again. `link` is the signed link from save_video_source / save_component.
import { api, type JsonObject } from "./http";

export interface PackageFile {
  path: string;
  content: string;
  /** The library image a picture is, as save-source.mjs reads it from images.json. */
  image?: string;
}

async function sha256(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const sub = (link: string, part: string) => {
  const url = new URL(link, "https://placeholder.invalid");
  url.pathname = `${url.pathname.replace(/\/$/, "")}/${part}`;
  return `${url.pathname}${url.search}`;
};

/** Returns the final commit answer (`{ ok: true, version, files, ... }`). */
export async function uploadPackage(link: string, files: PackageFile[], note = "Saved by a test", meta: JsonObject = {}): Promise<JsonObject> {
  const encoded = await Promise.all(
    files.map(async (f) => {
      const bytes = new TextEncoder().encode(f.content);
      return { path: f.path, bytes, sha256: await sha256(bytes), image: f.image };
    }),
  );
  const manifest = {
    note,
    meta,
    files: encoded.map((f) => ({ path: f.path, size: f.bytes.byteLength, sha256: f.sha256, ...(f.image ? { image: f.image } : {}) })),
  };
  const commit = async () => {
    const res = await api("POST", sub(link, "commit"), { body: manifest });
    if (res.status !== 200 || !res.json) throw new Error(`commit returned ${res.status}: ${res.text}`);
    return res.json;
  };
  let result = await commit();
  const missing = Array.isArray(result.missing) ? result.missing : [];
  if (result.ok !== true && missing.length) {
    for (const f of encoded.filter((e) => missing.includes(e.sha256))) {
      const put = await api("PUT", sub(link, `blob/${f.sha256}`), { body: f.bytes, headers: { "content-type": "application/octet-stream" } });
      if (put.status !== 200) throw new Error(`blob upload returned ${put.status}: ${put.text}`);
    }
    result = await commit();
  }
  return result;
}

/** A SOURCE.md / COMPONENT.md long enough to pass the "nearly empty" check. */
export const longDoc = (title: string) =>
  `# ${title}\n\n## What it is\n\nA package saved by an integration test. ${"It holds a small scene with a title card and one animated shape. ".repeat(4)}\n\n## How to render\n\nnpx remotion render Main out.mp4\n`;
