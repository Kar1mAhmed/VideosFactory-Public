// HTTP routes of the storage cleanup (admins only): the mode and wait setting, the last run, and
// "Run now (dry run)", which lists what a real run would delete and deletes nothing.
import { Hono } from "hono";
import type { StorageCleanupView } from "../../../../shared/contracts/storage-cleanup";
import { type AppEnv, actorOf } from "../../platform/env";
import { readJson } from "../../platform/http";
import { requireAdmin } from "../auth";
import { previewStorageCleanup, saveStorageCleanupSettings, storageCleanupView } from "./storage-cleanup.service";

export const storageCleanupRoutes = new Hono<AppEnv>();

storageCleanupRoutes.get("/storage-cleanup", requireAdmin, async (c) => c.json((await storageCleanupView(c.env)) satisfies StorageCleanupView));

storageCleanupRoutes.put("/storage-cleanup", requireAdmin, async (c) =>
  c.json((await saveStorageCleanupSettings(c.env, await readJson(c), actorOf(c.get("user")))) satisfies StorageCleanupView),
);

storageCleanupRoutes.post("/storage-cleanup/dry-run", requireAdmin, async (c) => {
  await previewStorageCleanup(c.env, "person");
  return c.json((await storageCleanupView(c.env)) satisfies StorageCleanupView);
});
