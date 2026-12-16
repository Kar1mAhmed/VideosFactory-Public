// HTTP routes of brief. The production brief of a project, as the dashboard shows it.
import { Hono } from "hono";
import type { BriefView } from "../../../../shared/contracts/brief";
import type { AppEnv } from "../../platform/env";
import { briefMarkdown } from "./brief.markdown";
import { loadBrief } from "./brief.service";

export const routes = new Hono<AppEnv>();

routes.get("/projects/:id/brief", async (c) => {
  return c.json({ brief: briefMarkdown(await loadBrief(c.env, c.req.param("id"))) } satisfies BriefView);
});
