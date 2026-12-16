// HTTP routes of ideas. The ideas board: ideas, their status, notes and pictures.
// Public: the signed links for an idea's pictures.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { IdeaDetail, IdeaListResponse, IdeaUploadResponse } from "../../../../shared/contracts/ideas";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { optionalString } from "../../platform/validate";
import { checkLink } from "../settings";
import { serveIdeaImage } from "./ideas.files";
import { addIdeaNote, archiveIdea, changeIdeaStatus, createIdea, getIdea, getIdeaRow, listIdeas, loadIdea, removeIdeaImage, updateIdea } from "./ideas.service";
import { ideaDetailView, ideaView } from "./ideas.view";
import { addIdeaImage } from "./pictures.service";

export const publicRoutes = new Hono<AppEnv>();

// A picture of an idea, sent by a Claude session (add_idea / get_idea give the link). ?cover=1 makes it the cover.
publicRoutes.put("/dl/ideas/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const row = await getIdeaRow(c.env, id);
  const actor = { kind: "claude" as const, id: row.created_by, name: "Claude (upload)" };
  const image = await addIdeaImage(
    c.env,
    { idea: row, file: { bytes: await c.req.arrayBuffer(), contentType: c.req.header("content-type") ?? "" }, cover: c.req.query("cover") === "1" },
    actor,
  );
  return c.json({ ok: true, idea: row.number, image } satisfies IdeaUploadResponse);
});

publicRoutes.get("/dl/idea-images/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveIdeaImage(c.env, id, true);
});

export const routes = new Hono<AppEnv>();

// Pictures are uploaded first with POST /images/upload (the same store as the image library), then attached by key.

const isAdmin = (c: { get: (k: "user") => { role: string } }) => c.get("user").role === "admin";

routes.get("/ideas", async (c) =>
  c.json({
    ideas: (await listIdeas(c.env, { status: c.req.query("status") || undefined, query: c.req.query("q") || undefined })).map(ideaView),
  } satisfies IdeaListResponse),
);

routes.post("/ideas", async (c) => {
  const row = await createIdea(c.env, await readJson(c), actorOf(c.get("user")));
  return c.json(ideaDetailView(await loadIdea(c.env, row)) satisfies IdeaDetail);
});

routes.get("/ideas/:ref", async (c) => c.json(ideaDetailView(await getIdea(c.env, c.req.param("ref"))) satisfies IdeaDetail));

routes.patch("/ideas/:ref", async (c) =>
  c.json(ideaDetailView(await loadIdea(c.env, await updateIdea(c.env, c.req.param("ref"), await readJson(c)))) satisfies IdeaDetail),
);

routes.post("/ideas/:ref/status", async (c) => {
  const b = await readJson(c);
  const row = await changeIdeaStatus(
    c.env,
    {
      ref: c.req.param("ref"),
      action: b.action,
      admin: isAdmin(c),
      takeOver: b.takeOver === true,
      reason: optionalString(b.reason),
      result: optionalString(b.result),
      note: optionalString(b.note),
    },
    actorOf(c.get("user")),
  );
  return c.json(ideaDetailView(await loadIdea(c.env, row)) satisfies IdeaDetail);
});

routes.post("/ideas/:ref/notes", async (c) => {
  const row = await getIdeaRow(c.env, c.req.param("ref"));
  await addIdeaNote(c.env, row.id, String((await readJson(c)).body ?? ""), actorOf(c.get("user")));
  return c.json(ideaDetailView(await getIdea(c.env, row.id)) satisfies IdeaDetail);
});

routes.post("/ideas/:ref/images", async (c) => {
  const row = await getIdeaRow(c.env, c.req.param("ref"));
  const b = await readJson(c);
  await addIdeaImage(
    c.env,
    { idea: row, file: { key: String(b.key ?? "") }, width: b.width, height: b.height, caption: b.caption, cover: b.cover === true },
    actorOf(c.get("user")),
  );
  return c.json(ideaDetailView(await getIdea(c.env, row.id)) satisfies IdeaDetail);
});

routes.delete("/ideas/:ref/images/:image", async (c) => {
  await removeIdeaImage(c.env, c.req.param("ref"), c.req.param("image"));
  return c.json(ideaDetailView(await getIdea(c.env, c.req.param("ref"))) satisfies IdeaDetail);
});

routes.delete("/ideas/:ref", async (c) => {
  await archiveIdea(c.env, c.req.param("ref"), actorOf(c.get("user")), isAdmin(c));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.get("/idea-images/:id", async (c) => serveIdeaImage(c.env, c.req.param("id"), c.req.query("download") === "1"));
