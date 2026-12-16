// HTTP routes of sounds. The sound library: browse, search, import, upload, edit, remove and play.
// Public: the signed download and upload links Claude sessions use.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import {
  SOUND_LIST_SORTS,
  type SoundImportResponse,
  type SoundKind,
  type SoundListResponse,
  type SoundListSort,
  type SoundReindexResponse,
  type SoundResponse,
  type SoundSearchResponse,
  type SoundUploadResponse,
  type StoredAudio,
} from "../../../../shared/contracts/sounds";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { requireAdmin } from "../auth";
import { checkLink } from "../settings";
import { importSounds, reindexSounds } from "./import.service";
import { searchSounds } from "./search.service";
import { serveSound, storeAudio, uploadSoundFile } from "./sounds.files";
import { addUploadedSound, browseSounds, getSoundRow, removeSound, updateSound } from "./sounds.service";
import { soundHit, soundListResponse, soundView } from "./sounds.view";

export const publicRoutes = new Hono<AppEnv>();

publicRoutes.get("/dl/sounds/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveSound(c.env, id, c.req.raw, true);
});

publicRoutes.put("/dl/sounds/:id", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "put", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const saved = await uploadSoundFile(c.env, { sound: id, bytes: () => c.req.arrayBuffer(), contentType: c.req.header("content-type") ?? "" });
  return c.json({ ok: true, sound: saved.slug, size: saved.size } satisfies SoundUploadResponse);
});

export const routes = new Hono<AppEnv>();

routes.get("/sounds", async (c) => {
  const q = (k: string) => c.req.query(k) ?? "";
  const kind: SoundKind = q("kind") === "music" ? "music" : "sfx";
  const sort: SoundListSort = (SOUND_LIST_SORTS as readonly string[]).includes(q("sort")) ? (q("sort") as SoundListSort) : "group";
  const limit = Math.min(Math.max(Number(q("limit")) || 200, 1), 500);
  const offset = Math.max(Number(q("offset")) || 0, 0);
  return c.json(
    soundListResponse(
      await browseSounds(c.env, { kind, query: q("q").slice(0, 200), category: q("category").slice(0, 60), sort, limit, offset }),
    ) satisfies SoundListResponse,
  );
});

// Ranked search: full-text index plus word scoring. The same search Claude gets through `search_sounds`.
routes.get("/sounds/search", async (c) => {
  const q = (k: string) => (c.req.query(k) ?? "").trim();
  const num = (k: string) => (q(k) && Number.isFinite(Number(q(k))) ? Number(q(k)) : undefined);
  const kind = q("kind") === "music" || q("kind") === "sfx" ? (q("kind") as SoundKind) : undefined;
  const result = await searchSounds(c.env, {
    query: q("q").slice(0, 200),
    kind,
    category: q("category").slice(0, 60) || undefined,
    source: q("source").slice(0, 60) || undefined,
    loop: q("loop") === "1" ? true : q("loop") === "0" ? false : undefined,
    minSeconds: num("min_seconds"),
    maxSeconds: num("max_seconds"),
    includeRisky: q("include_risky") === "1",
    includeCredit: q("include_credit") === "1",
    limit: num("limit"),
  });
  return c.json({ hits: result.hits.map(soundHit), total: result.total } satisfies SoundSearchResponse);
});

// Bulk add or refresh library sounds from the index on the library PC (`soundlib publish`). Admins only.
routes.post("/sounds/import", requireAdmin, async (c) => {
  const b = await readJson(c);
  return c.json((await importSounds(c.env, b.rows, actorOf(c.get("user")))) satisfies SoundImportResponse);
});

routes.post("/sounds/reindex", requireAdmin, async (c) => c.json((await reindexSounds(c.env)) satisfies SoundReindexResponse));

routes.post("/sounds/upload", async (c) =>
  c.json((await storeAudio(c.env, await c.req.arrayBuffer(), c.req.header("content-type") ?? "")) satisfies StoredAudio),
);

routes.post("/sounds", async (c) =>
  c.json({ sound: soundView(await addUploadedSound(c.env, await readJson(c), actorOf(c.get("user")))) } satisfies SoundResponse),
);

// One sound, so a link to it (/sounds?sound=<id>) opens even when it is not on the loaded page.
routes.get("/sounds/:id", async (c) => c.json({ sound: soundView(await getSoundRow(c.env, c.req.param("id"))) } satisfies SoundResponse));

routes.patch("/sounds/:id", async (c) => c.json({ sound: soundView(await updateSound(c.env, c.req.param("id"), await readJson(c))) } satisfies SoundResponse));

routes.delete("/sounds/:id", async (c) => {
  await removeSound(c.env, c.req.param("id"), actorOf(c.get("user")));
  return c.json({ ok: true } satisfies OkResponse);
});

routes.get("/sounds/:id/file", async (c) => serveSound(c.env, c.req.param("id"), c.req.raw, c.req.query("download") === "1"));
