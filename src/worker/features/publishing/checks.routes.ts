// HTTP routes of the platform checks of a video: read (running them once if none are
// stored), run again, and acknowledge a platform's warnings.
import { Hono } from "hono";
import type { CheckListResponse } from "../../../../shared/contracts/publishing";
import { type AppEnv, actorOf } from "../../platform/env";
import { acknowledgeCheck, ensureChecks, runChecks } from "./checks.service";
import { checkView } from "./checks.view";

export const checkRoutes = new Hono<AppEnv>();

checkRoutes.get("/videos/:id/checks", async (c) =>
  c.json({ checks: (await ensureChecks(c.env, c.req.param("id"))).map(checkView) } satisfies CheckListResponse),
);

checkRoutes.post("/videos/:id/checks", async (c) => c.json({ checks: (await runChecks(c.env, c.req.param("id"))).map(checkView) } satisfies CheckListResponse));

checkRoutes.post("/videos/:id/checks/:platform/ack", async (c) =>
  c.json({
    checks: (await acknowledgeCheck(c.env, c.req.param("id"), c.req.param("platform"), actorOf(c.get("user")))).map(checkView),
  } satisfies CheckListResponse),
);
