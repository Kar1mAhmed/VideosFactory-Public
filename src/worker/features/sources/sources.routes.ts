// HTTP routes of sources. Source packages of videos: list, read, files, zip, remove.
// Public: the signed links save-source.mjs and restore-source.mjs use.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { BlobUploadResponse, SourceDetailView, SourceListResponse, SourceManifestView } from "../../../../shared/contracts/sources";
import { type AppEnv, actorOf } from "../../platform/env";
import { checkLink } from "../settings";
import { putBlob } from "./commit.service";
import { serveSourceFileAt, serveSourceZip } from "./sources.files";
import { getSourceDetail, listSources, loadSource, removeSource } from "./sources.service";
import { sourceDetailView, sourceManifestView, sourceView } from "./sources.view";

export const publicRoutes = new Hono<AppEnv>();

// Source packages. One signed link per package covers its files: save-source.mjs sends the
// manifest (to /commit, a route of components, which records the components it used), uploads
// the files storage does not have yet, and sends the manifest again; restore-source.mjs reads
// the manifest and each file.
publicRoutes.put("/dl/sources/:id/blob/:sha", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await putBlob(c.env, c.req.param("sha"), c.req.raw)) } satisfies BlobUploadResponse);
});

publicRoutes.get("/dl/sources/:id/manifest", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json(sourceManifestView(await loadSource(c.env, id, c.req.query("version"))) satisfies SourceManifestView);
});

publicRoutes.get("/dl/sources/:id/file", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveSourceFileAt(c.env, id, c.req.query("version"), c.req.query("path") ?? "", true);
});

export const routes = new Hono<AppEnv>();

routes.get("/sources", async (c) =>
  c.json({
    sources: (await listSources(c.env, { projectId: c.req.query("project") || undefined, query: c.req.query("q") || undefined })).map(sourceView),
  } satisfies SourceListResponse),
);

routes.get("/sources/:id", async (c) =>
  c.json(sourceDetailView(await getSourceDetail(c.env, c.req.param("id"), c.req.query("version"))) satisfies SourceDetailView),
);

routes.get("/sources/:id/file", async (c) =>
  serveSourceFileAt(c.env, c.req.param("id"), c.req.query("version"), c.req.query("path") ?? "", c.req.query("download") === "1"),
);

routes.get("/sources/:id/zip", async (c) => serveSourceZip(c.env, c.req.param("id"), c.req.query("version")));

routes.delete("/sources/:id", async (c) => {
  await removeSource(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
