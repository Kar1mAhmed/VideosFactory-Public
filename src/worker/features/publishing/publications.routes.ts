// HTTP routes of posts: publications (queue, list, post now, delete) and posts a person
// recorded by hand.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { VideoWithStateResponse } from "../../../../shared/contracts/media";
import type { PublicationListResponse, PublicationResponse } from "../../../../shared/contracts/publishing";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { requireAdminOrCreator } from "../auth";
import { deletePublication, getPublicationRow, listPublicationsOfVideo, publishVideo, queuePublications } from "./publications.service";
import { missingPublicationView, publicationView } from "./publications.view";
import { deleteManualPost, recordManualPost, videoForManualPost } from "./publish-state.service";
import { videoWithStateView } from "./publish-state.view";

export const publicationRoutes = new Hono<AppEnv>();

// A post a person made by hand: the video is on that platform, and so published.
publicationRoutes.post("/videos/:id/manual-posts", async (c) => {
  // The video is looked up before the body is read: an unknown video is a 404 whatever was sent.
  const video = await videoForManualPost(c.env, c.req.param("id"));
  const b = await readJson(c);
  return c.json({
    video: videoWithStateView(await recordManualPost(c.env, { video, platform: b.platform, url: b.url }, actorOf(c.get("user")))),
  } satisfies VideoWithStateResponse);
});

publicationRoutes.delete("/manual-posts/:id", async (c) =>
  c.json({ video: videoWithStateView(await deleteManualPost(c.env, c.req.param("id"), actorOf(c.get("user")))) } satisfies VideoWithStateResponse),
);

publicationRoutes.get("/publications", async (c) =>
  c.json({ publications: (await listPublicationsOfVideo(c.env, c.req.query("video"))).map(publicationView) } satisfies PublicationListResponse),
);

publicationRoutes.get("/publications/:id", async (c) =>
  c.json({ publication: publicationView(await getPublicationRow(c.env, c.req.param("id"))) } satisfies PublicationResponse),
);

publicationRoutes.post("/publications", requireAdminOrCreator, async (c) => {
  const b = await readJson(c);
  return c.json({
    publications: (await queuePublications(c.env, text(b.videoId, 80), b.platforms, actorOf(c.get("user")))).map(publicationView),
  } satisfies PublicationListResponse);
});

// "Post now": uploads while the request is open (no time limit while the browser waits).
// If it is already posting (the cron picked it up), this returns the current state.
publicationRoutes.post("/publications/:id/publish", requireAdminOrCreator, async (c) => {
  const id = c.req.param("id");
  const row = await publishVideo(c.env, id);
  return c.json({ publication: row ? publicationView(row) : missingPublicationView(id) } satisfies PublicationResponse);
});

// Delete a stuck or failed publication so a new one can be created.
publicationRoutes.delete("/publications/:id", requireAdminOrCreator, async (c) => {
  await deletePublication(c.env, c.req.param("id"));
  return c.json({ ok: true } satisfies OkResponse);
});
