// HTTP routes of the team's audio folder in Google Drive. Every signed-in user can browse,
// play, download and upload; only inside "VideosFactory".
// Public: the signed curl links Claude sessions get from get_audio_folder_links and upload_to_audio_folder.
import { Hono } from "hono";
import type { AudioFolderListing, AudioFolderUploadResponse } from "../../../../shared/contracts/sounds";
import { type AppEnv, actorOf } from "../../platform/env";
import { text } from "../../platform/validate";
import { checkLink } from "../settings";
import { serveFolderFile } from "./audio-folder.files";
import { browseAudioFolder, uploadFolderFile } from "./audio-folder.service";

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get("/dl/audio-folder/files/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "drive-get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveFolderFile(c.env, id, c.req.raw, true);
});

publicRoutes.put("/dl/audio-folder/upload/:folder", async (c) => {
  const folder = c.req.param("folder");
  await checkLink(c.env, { purpose: "drive-put", id: folder, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const actor = { kind: "claude" as const, id: null, name: text(c.req.query("by"), 60) || "Claude" };
  const saved = await uploadFolderFile(c.env, { request: c.req.raw, folder: folder, name: c.req.query("name") ?? "" }, actor);
  return c.json({ ok: true, ...saved } satisfies AudioFolderUploadResponse);
});

export const routes = new Hono<AppEnv>();

routes.get("/audio-folder", async (c) => {
  const q = (k: string) => c.req.query(k) ?? "";
  const listing = await browseAudioFolder(c.env, { folder: q("folder") || null, page: q("page").slice(0, 500), search: q("q").slice(0, 100) });
  return c.json(listing satisfies AudioFolderListing);
});

routes.get("/audio-folder/files/:id", async (c) => serveFolderFile(c.env, c.req.param("id"), c.req.raw, c.req.query("download") === "1"));

routes.post("/audio-folder/upload", async (c) => {
  const actor = actorOf(c.get("user"));
  const saved = await uploadFolderFile(c.env, { request: c.req.raw, folder: c.req.query("folder") || null, name: c.req.query("name") ?? "" }, actor);
  return c.json({ ok: true, ...saved } satisfies AudioFolderUploadResponse);
});
