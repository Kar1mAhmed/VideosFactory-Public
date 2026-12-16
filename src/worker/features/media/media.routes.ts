// HTTP routes of media. Voiceovers and videos: list, read, edit, remove, serve the files.
// Public: the signed upload and download links of voiceovers and videos. Where a video is
// posted, its checks and its source come from publishing, which composes those steps.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type {
  MediaUploadResponse,
  VideoListResponse,
  VideoResponse,
  VideoWithStateResponse,
  VoiceoverListResponse,
  VoiceoverResponse,
} from "../../../../shared/contracts/media";
import { type AppEnv, actorOf, creatorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import {
  completeDirectUpload,
  completeReplacementUpload,
  editVideo,
  getVideoWithState,
  listVideosWithState,
  removeVideoFileOnly,
  uploadReplacementFile,
  uploadVideoFile,
  videoWithStateView,
} from "../publishing";
import { ownedProjectIds } from "../projects";
import { checkLink } from "../settings";
import { serveFullVideoFile, serveVideoFile, serveVideoPoster, serveVoiceoverFile } from "./media.files";
import { videoView, voiceoverView } from "./media.view";
import { getVideoRow, removeVideo, uploadPoster, uploadPreview } from "./videos.service";
import { getVoiceoverRow, listVoiceovers, removeVoiceover, updateVoiceover, uploadVoiceoverFile } from "./voiceovers.service";

export const publicRoutes = new Hono<AppEnv>();

const signedMedia = (table: "voiceovers" | "videos") => {
  publicRoutes.get(`/dl/${table}/:id`, async (c) => {
    const id = c.req.param("id");
    await checkLink(c.env, { purpose: "get", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
    return table === "videos"
      ? serveFullVideoFile(c.env, await getVideoRow(c.env, id), c.req.raw)
      : serveVoiceoverFile(c.env, await getVoiceoverRow(c.env, id), c.req.raw, true);
  });
  publicRoutes.put(`/dl/${table}/:id`, async (c) => {
    const id = c.req.param("id");
    await checkLink(c.env, { purpose: "put", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
    const saved = table === "videos" ? await uploadVideoFile(c.env, id, c.req.raw) : await uploadVoiceoverFile(c.env, id, c.req.raw);
    return c.json({ ok: true, ...saved } satisfies MediaUploadResponse);
  });
};
signedMedia("voiceovers");
signedMedia("videos");

// After a direct upload to R2 (presigned link from add_video): check the object and attach it.
publicRoutes.post("/dl/videos/:id/complete", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "complete", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await completeDirectUpload(c.env, id)) } satisfies MediaUploadResponse);
});

// A new render in place of the video's file (replace_video_file): through the Worker, or confirmed after a direct upload.
publicRoutes.put("/dl/videos/:id/replace", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "replace", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await uploadReplacementFile(c.env, id, c.req.raw)) } satisfies MediaUploadResponse);
});

publicRoutes.post("/dl/videos/:id/replace-complete", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "replace-complete", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await completeReplacementUpload(c.env, id)) } satisfies MediaUploadResponse);
});

publicRoutes.put("/dl/videos/:id/poster", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "poster", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  await uploadPoster(c.env, id, c.req.raw);
  return c.json({ ok: true } satisfies OkResponse);
});

publicRoutes.put("/dl/videos/:id/preview", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "preview", id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await uploadPreview(c.env, id, c.req.raw)) } satisfies MediaUploadResponse);
});

export const routes = new Hono<AppEnv>();

routes.get("/voiceovers", async (c) =>
  c.json({
    voiceovers: (await listVoiceovers(c.env, c.req.query("project") || undefined, await ownedProjectIds(c.env, creatorOf(c.get("user"))))).map(voiceoverView),
  } satisfies VoiceoverListResponse),
);

routes.get("/voiceovers/:id/file", async (c) =>
  serveVoiceoverFile(c.env, await getVoiceoverRow(c.env, c.req.param("id")), c.req.raw, c.req.query("download") === "1"),
);

routes.patch("/voiceovers/:id", async (c) =>
  c.json({ voiceover: voiceoverView(await updateVoiceover(c.env, c.req.param("id"), await readJson(c))) } satisfies VoiceoverResponse),
);

routes.delete("/voiceovers/:id", async (c) => {
  await removeVoiceover(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

// Each video carries where it is published, per platform (shared/domain/publishing.ts), so every list
// shows the same answer. publications is the raw list behind it.
routes.get("/videos", async (c) =>
  c.json({
    videos: (
      await listVideosWithState(c.env, {
        projectId: c.req.query("project") || undefined,
        projectIds: await ownedProjectIds(c.env, creatorOf(c.get("user"))),
        status: c.req.query("status") || undefined,
      })
    ).map(videoWithStateView),
  } satisfies VideoListResponse),
);

routes.get("/videos/:id", async (c) =>
  c.json({ video: videoWithStateView(await getVideoWithState(c.env, c.req.param("id"))) } satisfies VideoWithStateResponse),
);

routes.get("/videos/:id/file", async (c) => serveVideoFile(c.env, await getVideoRow(c.env, c.req.param("id")), c.req.raw, c.req.query("download") === "1"));

routes.post("/videos/:id/remove-file", async (c) =>
  c.json({ video: videoView(await removeVideoFileOnly(c.env, c.req.param("id"), actorOf(c.get("user")))) } satisfies VideoResponse),
);

routes.get("/videos/:id/poster", async (c) => serveVideoPoster(c.env, await getVideoRow(c.env, c.req.param("id")), c.req.raw));

routes.patch("/videos/:id", async (c) => {
  const fields = await readJson(c);
  return c.json({ video: videoView(await editVideo(c.env, { id: c.req.param("id"), fields }, actorOf(c.get("user")))) } satisfies VideoResponse);
});

routes.delete("/videos/:id", async (c) => {
  await removeVideo(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});
