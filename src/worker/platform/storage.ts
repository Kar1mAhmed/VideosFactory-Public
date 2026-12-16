// R2 storage helpers: sending a stored file as a response, reading a picture back, storing an
// image under its content hash, and direct uploads to R2 with presigned links.
//
// Direct uploads to R2 with presigned S3 links. A Worker can only receive a
// request body up to 100 MB, so a large video cannot pass through it. Instead
// the session PUTs the file straight to R2 through a link signed here (AWS
// Signature V4, query-string form), then calls a signed "complete" link so the
// Worker checks the object and attaches it to its row.
//
// Needs two secrets from an R2 API token scoped to the assets bucket
// (Object Read & Write): R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY. Without
// them the old upload-through-the-Worker links are used (95 MB cap).

import { sha256Hex } from "./crypto";
import type { Env } from "./env";
import { fail } from "./errors";

const enc = new TextEncoder();

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const hmac = async (key: ArrayBuffer | Uint8Array, data: string) =>
  crypto.subtle.sign("HMAC", await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]), enc.encode(data));

// RFC 3986 encoding, as S3 expects in canonical requests.
const uri = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export const directUploadReady = (env: Env) => Boolean(env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_ACCOUNT_ID && env.R2_BUCKET_NAME);

/** A presigned PUT link for one object. The upload must send exactly this Content-Type. */
export async function presignPut(env: Env, key: string, contentType: string, seconds = 7200): Promise<string> {
  if (!directUploadReady(env)) throw new Error("R2 direct upload is not configured");
  const host = `${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;
  const path = `/${env.R2_BUCKET_NAME}/${key.split("/").map(uri).join("/")}`;
  const t = new Date()
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, ""); // 20261210T010203Z
  const day = t.slice(0, 8);
  const scope = `${day}/auto/s3/aws4_request`;
  const signedHeaders = "content-type;host";
  const query: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${env.R2_ACCESS_KEY_ID}/${scope}`],
    ["X-Amz-Date", t],
    ["X-Amz-Expires", String(Math.min(Math.max(seconds, 60), 604800))],
    ["X-Amz-SignedHeaders", signedHeaders],
  ];
  const qs = query
    .map(([k, v]) => [uri(k), uri(v)])
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonical = ["PUT", path, qs, `content-type:${contentType}\nhost:${host}\n`, signedHeaders, "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = ["AWS4-HMAC-SHA256", t, scope, await sha256Hex(canonical)].join("\n");
  let k: ArrayBuffer = await hmac(enc.encode(`AWS4${env.R2_SECRET_ACCESS_KEY}`), day);
  k = await hmac(k, "auto");
  k = await hmac(k, "s3");
  k = await hmac(k, "aws4_request");
  const signature = hex(await hmac(k, toSign));
  return `https://${host}${path}?${qs}&X-Amz-Signature=${signature}`;
}

// ---- stored files as responses ----
// Three ways to send a stored object: serveWhole (the whole object, with the headers the caller
// gives), serveRanged (honouring Range, so players can seek) and serveMediaFile (serveRanged
// with the headers every voiceover, video and preview gets). pictureHeaders are the headers of
// a picture people upload, which must never run as a page.

/** A stored object sent whole with the headers `headersOf` gives for it; a 404 with `missing` when it is not in storage. */
export async function serveWhole(env: Env, key: string, missing: string, headersOf: (obj: R2ObjectBody) => Record<string, string>): Promise<Response> {
  const obj = await env.ASSETS_BUCKET.get(key);
  if (!obj) throw fail(404, missing);
  return new Response(obj.body, { headers: headersOf(obj) });
}

/** A stored object, 206 with Content-Range when the request asks for a range, else whole; a 404 with `missing` when it is not in storage. */
export async function serveRanged(env: Env, request: Request, file: { key: string; missing: string; headers: Headers }): Promise<Response> {
  const wantsRange = request.headers.has("range");
  const obj = await env.ASSETS_BUCKET.get(file.key, wantsRange ? { range: request.headers } : undefined);
  if (!obj) throw fail(404, file.missing);
  return rangedResponse(obj, file.headers, wantsRange);
}

/** A voiceover, video, preview or poster: ranged, cached a day, downloaded as `<name>.<stored extension>`. */
export async function serveMediaFile(
  env: Env,
  request: Request,
  file: { key: string | null; contentType: string | null; name: string; download: boolean },
): Promise<Response> {
  if (!file.key) throw fail(404, "The file for this has not been uploaded yet.");
  const key = file.key;
  return serveRanged(env, request, {
    key,
    missing: "The file is missing from storage.",
    headers: new Headers({
      "content-type": file.contentType ?? "application/octet-stream",
      "accept-ranges": "bytes",
      "cache-control": "private, max-age=86400",
      "x-content-type-options": "nosniff",
      "content-disposition": `${file.download ? "attachment" : "inline"}; filename="${file.name.replace(/[^\w.-]+/g, "-")}.${key.split(".").pop()}"`,
    }),
  });
}

/** The headers of a picture people upload (image library, idea pictures): cached a day, and sandboxed so an SVG is shown as a file, never run as a page. */
export const pictureHeaders = (obj: R2ObjectBody, picture: { contentType: string; fileName: string; download: boolean }): Record<string, string> => ({
  "content-type": picture.contentType,
  "content-length": String(obj.size),
  "cache-control": "private, max-age=86400",
  "x-content-type-options": "nosniff",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
  "content-disposition": `${picture.download ? "attachment" : "inline"}; filename="${picture.fileName}"`,
});

/** A stored picture read for a tool reply: an SVG as its text, anything else as bytes; null when it is not in storage. */
export type StoredPicture = { kind: "svg"; text: string } | { kind: "bytes"; bytes: ArrayBuffer };

export async function readPicture(env: Env, key: string, contentType: string): Promise<StoredPicture | null> {
  const obj = await env.ASSETS_BUCKET.get(key);
  if (!obj) return null;
  return contentType === "image/svg+xml" ? { kind: "svg", text: await obj.text() } : { kind: "bytes", bytes: await obj.arrayBuffer() };
}

/** An R2 object as a response: 206 with Content-Range when a range was asked for and given, else the whole file. */
function rangedResponse(obj: R2ObjectBody, headers: Headers, wantsRange: boolean): Response {
  const range = obj.range as { offset?: number; length?: number } | undefined;
  if (wantsRange && range && typeof range.offset === "number") {
    const length = range.length ?? obj.size - range.offset;
    headers.set("content-range", `bytes ${range.offset}-${range.offset + length - 1}/${obj.size}`);
    headers.set("content-length", String(length));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set("content-length", String(obj.size));
  return new Response(obj.body, { headers });
}

/** Image types the dashboard stores as assets, with the file extension each is kept under. */
export const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
};

/** Store bytes at assets/<sha256>.<ext> unless that key already exists; the key is returned. */
export async function putContentAddressed(env: Env, bytes: ArrayBuffer | Uint8Array, contentType: string, ext: string): Promise<string> {
  const key = `assets/${await sha256Hex(bytes)}.${ext}`;
  if (!(await env.ASSETS_BUCKET.head(key))) await env.ASSETS_BUCKET.put(key, bytes, { httpMetadata: { contentType } });
  return key;
}

/** A stored file read in pieces, for uploads to outside services (integrations/ take one). */
export interface FileSource {
  /** The size in bytes. */
  size(): Promise<number>;
  /** `length` bytes from `offset`, as a stream with a known length. */
  slice(offset: number, length: number): Promise<ReadableStream>;
  /** The whole file as a stream with a known length. */
  stream(): Promise<{ body: ReadableStream; size: number }>;
}

/**
 * A stored file read straight from R2 as it is sent. Reading it into memory first breaks on
 * large renders: a Worker has about 128 MB of memory and videos can be up to 2 GB.
 * FixedLengthStream keeps the Content-Length the platforms require while sending the bytes
 * as they arrive. Each read throws `missing` when the object is not in storage.
 */
export function storedFileSource(env: Env, key: string, missing: string): FileSource {
  const piped = (body: ReadableStream, length: number) => {
    const { readable, writable } = new FixedLengthStream(length);
    void body.pipeTo(writable).catch(() => null); // a failed pipe surfaces as a failed upload
    return readable;
  };
  return {
    async size() {
      const head = await env.ASSETS_BUCKET.head(key);
      if (!head) throw new Error(missing);
      return head.size;
    },
    async slice(offset, length) {
      const part = await env.ASSETS_BUCKET.get(key, { range: { offset, length } });
      if (!part) throw new Error(missing);
      return piped(part.body, length);
    },
    async stream() {
      const obj = await env.ASSETS_BUCKET.get(key);
      if (!obj) throw new Error(missing);
      return { body: piped(obj.body, obj.size), size: obj.size };
    },
  };
}
