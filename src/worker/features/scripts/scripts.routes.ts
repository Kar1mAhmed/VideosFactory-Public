// HTTP routes of scripts. Scripts written by Claude and reviewed here: the Scripts tab, versions, edits,
// status, comments and requests.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { CommentSavedView, RequestSavedView, ScriptSavedView, ScriptsTabView, ScriptVersionsView } from "../../../../shared/contracts/scripts";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { addComment, deleteComment, reopenComment, resolveComment } from "./comments.service";
import { cancelRequest, createRequest } from "./requests.service";
import { archiveScript, editScript, getScriptRow, listVersions, setScriptStatus } from "./scripts.service";
import { commentView, requestView, scriptVersionView, scriptView, scriptsTabView } from "./scripts.view";
import { scriptsTab } from "./work.service";

export const routes = new Hono<AppEnv>();

routes.get("/projects/:id/scripts", async (c) => c.json(scriptsTabView(await scriptsTab(c.env, c.req.param("id"))) satisfies ScriptsTabView));

routes.get("/scripts/:id/versions", async (c) => {
  const row = await getScriptRow(c.env, c.req.param("id"));
  return c.json({ versions: (await listVersions(c.env, row.id)).map(scriptVersionView) } satisfies ScriptVersionsView);
});

routes.patch("/scripts/:id", async (c) => {
  const row = await editScript(c.env, { id: c.req.param("id"), changes: () => readJson(c) }, actorOf(c.get("user")));
  return c.json({ script: scriptView(row) } satisfies ScriptSavedView);
});

routes.post("/scripts/:id/status", async (c) => {
  const row = await setScriptStatus(c.env, { id: c.req.param("id"), status: (await readJson(c)).status }, actorOf(c.get("user")));
  return c.json({ script: scriptView(row) } satisfies ScriptSavedView);
});

routes.delete("/scripts/:id", async (c) => {
  await archiveScript(c.env, { id: c.req.param("id") }, actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.post("/projects/:id/comments", async (c) => {
  const b = await readJson(c);
  const row = await addComment(
    c.env,
    { projectId: c.req.param("id"), scriptId: text(b.scriptId, 60) || null, scope: b.scope, quote: b.quote, body: b.body },
    actorOf(c.get("user")),
  );
  return c.json({ comment: commentView(row) } satisfies CommentSavedView);
});

routes.post("/comments/:id/resolve", async (c) =>
  c.json({ comment: commentView(await resolveComment(c.env, { id: c.req.param("id") }, actorOf(c.get("user")))) } satisfies CommentSavedView),
);
routes.post("/comments/:id/reopen", async (c) => c.json({ comment: commentView(await reopenComment(c.env, c.req.param("id"))) } satisfies CommentSavedView));
routes.delete("/comments/:id", async (c) => {
  await deleteComment(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.post("/projects/:id/script-requests", async (c) => {
  const row = await createRequest(c.env, { projectId: c.req.param("id"), fields: await readJson(c) }, actorOf(c.get("user")));
  return c.json({ request: requestView(row) } satisfies RequestSavedView);
});

routes.post("/script-requests/:id/cancel", async (c) =>
  c.json({ request: requestView(await cancelRequest(c.env, c.req.param("id"), actorOf(c.get("user")))) } satisfies RequestSavedView),
);
