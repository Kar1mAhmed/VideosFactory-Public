// HTTP routes of activity. The activity feed.
import { Hono } from "hono";
import type { ActivityListView } from "../../../../shared/contracts/activity";
import type { AppEnv } from "../../platform/env";
import { listActivity } from "./activity.service";
import { activityView } from "./activity.view";

export const routes = new Hono<AppEnv>();

routes.get("/activity", async (c) => {
  return c.json({ activity: (await listActivity(c.env, c.req.query("project"))).map(activityView) } satisfies ActivityListView);
});
