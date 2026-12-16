// HTTP routes of projects. Projects: list, create, read, update, history and restore, change style, archive.
// Public: the signed upload link for a branding file.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { BrandFileUploadResponse, ProjectDetailView, ProjectHistoryResponse, ProjectListResponse, ProjectResponse, ProjectSavedView } from "../../../../shared/contracts/projects";
import { type AppEnv, actorOf, creatorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { countScriptsToReview } from "../scripts";
import { checkLink } from "../settings";
import { attachBrandFile } from "./branding.service";
import { archiveProject, createProject, getProjectDetail, listProjectHistory, listProjects, restoreProject, setProjectStyle, updateProject } from "./projects.service";
import { historyEntry, projectDetailView, projectListItem, projectView } from "./projects.view";
import { projectSetup } from "./setup.rules";

export const publicRoutes = new Hono<AppEnv>();

// A branding file (logo, banner) a Claude session uploads to a project. The id is <projectId>~<fileId>.
publicRoutes.put("/dl/branding/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await attachBrandFile(c.env, { id, bytes: await c.req.arrayBuffer(), contentType: c.req.header("content-type") ?? "" })) } satisfies BrandFileUploadResponse);
});

export const routes = new Hono<AppEnv>();

routes.get("/projects", async (c) => c.json({ projects: (await listProjects(c.env, creatorOf(c.get("user")))).map(projectListItem) } satisfies ProjectListResponse));

routes.post("/projects", async (c) => {
  const row = await createProject(c.env, await readJson(c), actorOf(c.get("user")));
  return c.json({ project: projectView(row) } satisfies ProjectResponse);
});

routes.get("/projects/:id", async (c) => {
  const detail = await getProjectDetail(c.env, c.req.param("id"));
  return c.json(projectDetailView(detail, await countScriptsToReview(c.env, detail.row.id)) satisfies ProjectDetailView);
});

routes.patch("/projects/:id", async (c) => {
  const row = await updateProject(c.env, { id: c.req.param("id"), changes: await readJson(c) }, actorOf(c.get("user")));
  return c.json({ project: projectView(row), setup: projectSetup(row) } satisfies ProjectSavedView);
});

routes.get("/projects/:id/history", async (c) => c.json({ history: (await listProjectHistory(c.env, c.req.param("id"))).map(historyEntry) } satisfies ProjectHistoryResponse));

routes.post("/projects/:id/restore", async (c) => {
  const b = await readJson(c);
  const row = await restoreProject(c.env, { project: c.req.param("id"), historyId: text(b.historyId, 40) }, actorOf(c.get("user")));
  return c.json({ project: projectView(row), setup: projectSetup(row) } satisfies ProjectSavedView);
});

routes.post("/projects/:id/style", async (c) => {
  const b = await readJson(c);
  const row = await setProjectStyle(c.env, { project: c.req.param("id"), libraryStyleId: text(b.styleId, 80) }, actorOf(c.get("user")));
  return c.json({ project: projectView(row) } satisfies ProjectResponse);
});

routes.delete("/projects/:id", async (c) => {
  await archiveProject(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
