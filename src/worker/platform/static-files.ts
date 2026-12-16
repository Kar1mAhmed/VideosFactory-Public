// Serving the built site's hashed files under /assets/. A file that is not there (an old or a
// not-yet-live build) must answer a 404 that nobody keeps: the static-file layer would otherwise send
// the dashboard's index.html, and with the year-long `immutable` header a browser that got it once
// would keep failing on that page until its cache was cleared.

/** A real file's name carries its content hash, so a browser may keep it for good. */
export const HASHED_ASSET_CACHE = "public, max-age=31536000, immutable";

/** The response for a GET under /assets/: the file, or an uncached 404 when there is no such file. */
export async function serveHashedAsset(assets: Fetcher, request: Request): Promise<Response> {
  const response = await assets.fetch(request);
  if (response.status === 304) return response;
  const type = response.headers.get("content-type") ?? "";
  // Only the single-page fallback is HTML here: the build puts no .html under /assets/.
  if (response.ok && !type.startsWith("text/html")) {
    const file = new Response(response.body, response);
    file.headers.set("cache-control", HASHED_ASSET_CACHE);
    return file;
  }
  return new Response("Not found.", {
    status: 404,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });
}
