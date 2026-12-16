// HTTP routes of the rules registry: everyone signed in reads the rules; admins edit a row,
// and approve or reject a proposal from the weekly watcher.
import { Hono } from "hono";
import type { PlatformRuleListResponse, PlatformRuleResponse } from "../../../../shared/contracts/publishing";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { requireAdmin } from "../auth";
import { approveRule, editRule, listRules, rejectRule } from "./platform-rules.service";
import { platformRuleView } from "./platform-rules.view";

export const platformRuleRoutes = new Hono<AppEnv>();

platformRuleRoutes.get("/platform-rules", async (c) => {
  const at = new Date();
  return c.json({ rules: (await listRules(c.env)).map((r) => platformRuleView(r, at)) } satisfies PlatformRuleListResponse);
});

platformRuleRoutes.patch("/platform-rules/:uid", requireAdmin, async (c) => {
  const done = await editRule(c.env, c.req.param("uid"), await readJson(c), actorOf(c.get("user")));
  return c.json({ rule: platformRuleView(done.rule), rechecked: done.rechecked } satisfies PlatformRuleResponse);
});

platformRuleRoutes.post("/platform-rules/:uid/approve", requireAdmin, async (c) => {
  const done = await approveRule(c.env, c.req.param("uid"), actorOf(c.get("user")));
  return c.json({ rule: platformRuleView(done.rule), rechecked: done.rechecked } satisfies PlatformRuleResponse);
});

platformRuleRoutes.post("/platform-rules/:uid/reject", requireAdmin, async (c) => {
  const done = await rejectRule(c.env, c.req.param("uid"), actorOf(c.get("user")));
  return c.json({ rule: platformRuleView(done.rule), rechecked: done.rechecked } satisfies PlatformRuleResponse);
});
