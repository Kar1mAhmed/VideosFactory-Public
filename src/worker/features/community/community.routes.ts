// HTTP routes of community. The feed of threads (?project=, ?before=), posting or replying, and
// deleting a post (one's own, or any for an admin).
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { CommunityFeedView, CommunityPostResultView } from "../../../../shared/contracts/community";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { communityFeed, deletePost, postToCommunity } from "./community.service";
import { postView, threadView } from "./community.view";

export const routes = new Hono<AppEnv>();

routes.get("/community", async (c) => {
  const user = c.get("user");
  const feed = await communityFeed(c.env, { projectId: c.req.query("project") || null, before: c.req.query("before") });
  return c.json({ threads: feed.threads.map((t) => threadView(t, user)), nextBefore: feed.nextBefore } satisfies CommunityFeedView);
});

routes.post("/community/posts", async (c) => {
  const user = c.get("user");
  const b = await readJson(c);
  const post = await postToCommunity(
    c.env,
    { body: b.body, replyTo: b.replyTo, project: b.projectId, videoId: b.videoId, scriptId: b.scriptId },
    actorOf(user),
  );
  return c.json({ post: postView(post, user) } satisfies CommunityPostResultView);
});

routes.delete("/community/posts/:id", async (c) => {
  await deletePost(c.env, c.req.param("id"), c.get("user"));
  return c.json({ ok: true } satisfies OkResponse);
});
