// HTTP routes of channel health: read every channel's (or one project's), and, for admins, set
// monetization and the pace limit, record a strike or warning, and resolve one.
import { Hono } from "hono";
import type { ChannelHealthItemResponse, ChannelHealthResponse } from "../../../../shared/contracts/publishing";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { requireAdmin } from "../auth";
import { addChannelIncident, listChannelHealth, resolveChannelIncident, updateChannelHealth } from "./health.service";
import { channelHealthView } from "./health.view";

export const healthRoutes = new Hono<AppEnv>();

healthRoutes.get("/channel-health", async (c) =>
  c.json({ channels: (await listChannelHealth(c.env, c.req.query("project") || undefined)).map(channelHealthView) } satisfies ChannelHealthResponse),
);

healthRoutes.patch("/channel-health/:accountId", requireAdmin, async (c) => {
  const b = await readJson(c);
  const h = await updateChannelHealth(
    c.env,
    c.req.param("accountId"),
    { monetization: b.monetization, monetizationNote: b.monetizationNote, dailyLimit: b.dailyLimit },
    actorOf(c.get("user")),
  );
  return c.json({ channel: channelHealthView(h) } satisfies ChannelHealthItemResponse);
});

healthRoutes.post("/channel-health/:accountId/incidents", requireAdmin, async (c) => {
  const b = await readJson(c);
  const h = await addChannelIncident(c.env, c.req.param("accountId"), { kind: b.kind, happenedOn: b.happenedOn, note: b.note }, actorOf(c.get("user")));
  return c.json({ channel: channelHealthView(h) } satisfies ChannelHealthItemResponse);
});

healthRoutes.post("/channel-incidents/:id/resolve", requireAdmin, async (c) =>
  c.json({ channel: channelHealthView(await resolveChannelIncident(c.env, c.req.param("id"), actorOf(c.get("user")))) } satisfies ChannelHealthItemResponse),
);
