import { describe, expect, it } from "vitest";
import { HASHED_ASSET_CACHE, serveHashedAsset } from "./static-files";

const fetcher = (response: Response) => ({ fetch: async () => response }) as unknown as Fetcher;
const request = new Request("https://dash.example.com/assets/ProjectsPage-abc123.js");

describe("serveHashedAsset", () => {
  it("passes a real file through and lets the browser keep it", async () => {
    const res = await serveHashedAsset(fetcher(new Response("export{}", { headers: { "content-type": "text/javascript" } })), request);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/javascript");
    expect(res.headers.get("cache-control")).toBe(HASHED_ASSET_CACHE);
    expect(await res.text()).toBe("export{}");
  });

  it("turns the index.html fallback for a missing file into a 404 nobody caches", async () => {
    const res = await serveHashedAsset(
      fetcher(
        new Response("<!doctype html>", {
          headers: { "content-type": "text/html", "cache-control": HASHED_ASSET_CACHE },
        }),
      ),
      request,
    );
    expect(res.status).toBe(404);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("content-type")).not.toContain("html");
  });

  it("answers 404 for any other failure and keeps a 304 as it is", async () => {
    expect((await serveHashedAsset(fetcher(new Response(null, { status: 404 })), request)).status).toBe(404);
    expect((await serveHashedAsset(fetcher(new Response(null, { status: 304 })), request)).status).toBe(304);
  });
});
