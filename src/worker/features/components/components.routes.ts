// HTTP routes of components. Reusable video components: list, read, preview, files, edit, remove.
// Public: the signed links save-component.mjs and get-component.mjs use.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type {
  ComponentCommitView,
  ComponentDetailView,
  ComponentListResponse,
  ComponentManifestView,
  ComponentPreviewResponse,
  ComponentResponse,
} from "../../../../shared/contracts/components";
import type { BlobUploadResponse, SourceCommitResult } from "../../../../shared/contracts/sources";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { checkLink } from "../settings";
import { putBlob } from "../sources";
import { putComponentPreview, saveComponentFromLink } from "./commit.service";
import { serveComponentFileAt, serveComponentPreview } from "./components.files";
import { editComponent, getComponentDetail, listComponents, loadComponent, removeComponent, saveSourceRecordingComponents } from "./components.service";
import { componentDetailView, componentManifestView, componentView } from "./components.view";

export const publicRoutes = new Hono<AppEnv>();

// A source package version saved through its signed link (save-source.mjs), with the
// components its manifest names recorded as used. The route lives here because components
// build on sources: sources never names components.
publicRoutes.post("/dl/sources/:id/commit", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json(
    (await saveSourceRecordingComponents(c.env, {
      id,
      readManifest: () => readJson(c),
      voiceoverId: text(c.req.query("vo"), 60),
    })) satisfies SourceCommitResult,
  );
});

// Components. One signed link per component: save-component.mjs sends the manifest,
// uploads what storage lacks and the preview picture; get-component.mjs reads the
// manifest and each file.
publicRoutes.post("/dl/components/:id/commit", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json((await saveComponentFromLink(c.env, id, () => readJson(c))) satisfies ComponentCommitView);
});

publicRoutes.put("/dl/components/:id/blob/:sha", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await putBlob(c.env, c.req.param("sha"), c.req.raw)) } satisfies BlobUploadResponse);
});

publicRoutes.put("/dl/components/:id/preview", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await putComponentPreview(c.env, id, c.req.raw)) } satisfies ComponentPreviewResponse);
});

publicRoutes.get("/dl/components/:id/manifest", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json(componentManifestView(await loadComponent(c.env, id, c.req.query("version"))) satisfies ComponentManifestView);
});

publicRoutes.get("/dl/components/:id/file", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveComponentFileAt(c.env, id, c.req.query("version"), c.req.query("path") ?? "", true);
});

export const routes = new Hono<AppEnv>();

routes.get("/components", async (c) => {
  const filter = {
    projectId: c.req.query("project") || undefined,
    query: c.req.query("q") || undefined,
    kind: c.req.query("kind") || undefined,
    includeRetired: c.req.query("retired") === "1",
  };
  return c.json({ components: (await listComponents(c.env, filter)).map(componentView) } satisfies ComponentListResponse);
});

routes.get("/components/:id", async (c) =>
  c.json(componentDetailView(await getComponentDetail(c.env, c.req.param("id"), c.req.query("version"))) satisfies ComponentDetailView),
);

routes.get("/components/:id/preview", async (c) => serveComponentPreview(c.env, c.req.param("id"), c.req.raw));

routes.get("/components/:id/file", async (c) =>
  serveComponentFileAt(c.env, c.req.param("id"), c.req.query("version"), c.req.query("path") ?? "", c.req.query("download") === "1"),
);

routes.patch("/components/:id", async (c) => {
  const b = await readJson(c);
  return c.json({
    component: componentView(await editComponent(c.env, { component: c.req.param("id"), changes: b }, actorOf(c.get("user")))),
  } satisfies ComponentResponse);
});

routes.delete("/components/:id", async (c) => {
  await removeComponent(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
