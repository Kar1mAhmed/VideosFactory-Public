// HTTP routes of styles. The style library: list, create or copy, read a version, save, restore, publish a
// project's style to the library, remove. Public: the signed link Claude sessions upload style pictures with.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { StyleAssetUploadResponse, StyleCreatedResponse, StyleDetailView, StyleListResponse } from "../../../../shared/contracts/styles";
import { defaultPackage } from "../../../../shared/domain/style";
import { type AppEnv, type Env, actorOf, creatorOf } from "../../platform/env";
import { fail } from "../../platform/errors";
import { readJson } from "../../platform/http";
import { optionalNumber, optionalString, text } from "../../platform/validate";
import { findProjectName } from "../projects";
import { checkLink } from "../settings";
import { MAX_UPLOAD_BYTES, addLibraryStyle, archiveLibraryStyle, editStyle, publishStyle, uploadStyleAsset } from "./library.service";
import { getStyleDetail, listStyles, restoreStyle } from "./styles.service";
import { styleDetailView, styleListItem } from "./styles.view";

export const publicRoutes = new Hono<AppEnv>();

// The signed curl link from get_style_upload_link: one picture per request, as multipart form
// fields file, kind and caption (curl -F sets the file's type and encodes any caption).
publicRoutes.post("/dl/style-assets/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "style-asset", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const form = await c.req.parseBody().catch(() => null);
  const file = form?.file;
  if (!form || !file || typeof file === "string" || Array.isArray(file)) throw fail(400, 'Send the picture as a form field: -F "file=@frame.jpg".');
  if (file.size > MAX_UPLOAD_BYTES) throw fail(413, "The image must be at most 8 MB. Export it as JPG or WebP.");
  const actor = { kind: "claude" as const, id: null, name: text(c.req.query("by"), 60) || "Claude" };
  const added = await uploadStyleAsset(
    c.env,
    id,
    { kind: form.kind, caption: form.caption, contentType: file.type, bytes: new Uint8Array(await file.arrayBuffer()) },
    actor,
  );
  return c.json({ ok: true, ...added } satisfies StyleAssetUploadResponse);
});

export const routes = new Hono<AppEnv>();

/** The style page of one version, with the project that owns a project copy. */
async function detailOf(env: Env, idOrSlug: string, version?: number): Promise<StyleDetailView> {
  const detail = await getStyleDetail(env, idOrSlug, version);
  const projectId = detail.loaded.style.project_id;
  return styleDetailView(detail, projectId ? await findProjectName(env, projectId) : null);
}

routes.get("/styles", async (c) =>
  c.json({ styles: (await listStyles(c.env, "library", creatorOf(c.get("user")))).map(styleListItem) } satisfies StyleListResponse),
);

routes.post("/styles", async (c) => {
  const b = await readJson(c);
  const style = await addLibraryStyle(
    c.env,
    { name: text(b.name, 80), summary: text(b.summary, 400), fromStyleId: text(b.fromStyleId, 80), package: defaultPackage(), note: "Created" },
    actorOf(c.get("user")),
  );
  return c.json({ id: style.id } satisfies StyleCreatedResponse);
});

routes.get("/styles/:id", async (c) => {
  const v = c.req.query("version");
  return c.json((await detailOf(c.env, c.req.param("id"), v ? Number(v) : undefined)) satisfies StyleDetailView);
});

routes.put("/styles/:id", async (c) => {
  const b = await readJson(c);
  const input = {
    name: optionalString(b.name),
    summary: optionalString(b.summary),
    package: b.package,
    note: text(b.note, 300),
    baseVersion: optionalNumber(b.baseVersion),
  };
  const saved = await editStyle(c.env, c.req.param("id"), input, actorOf(c.get("user")));
  return c.json((await detailOf(c.env, saved.style.id)) satisfies StyleDetailView);
});

routes.post("/styles/:id/restore", async (c) => {
  const saved = await restoreStyle(c.env, { style: c.req.param("id"), version: (await readJson(c)).version }, actorOf(c.get("user")));
  return c.json((await detailOf(c.env, saved.style.id)) satisfies StyleDetailView);
});

// Save a project's edited style into the library so other projects can pick it.
routes.post("/styles/:id/publish", async (c) => {
  const b = await readJson(c);
  const style = await publishStyle(c.env, c.req.param("id"), text(b.name, 80), actorOf(c.get("user")));
  return c.json({ id: style.id } satisfies StyleCreatedResponse);
});

routes.delete("/styles/:id", async (c) => {
  await archiveLibraryStyle(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
