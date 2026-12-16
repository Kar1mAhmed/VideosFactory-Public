// Cron (daily): delete the R2 file of videos posted on every platform. It is a dry run unless an
// admin switched the cleanup to delete (Settings, Configuration); the rules and safety gates are in
// features/publishing/storage-cleanup.*.
import { runStorageCleanup } from "../features/publishing";
import type { Env } from "../platform/env";

export const storageCleanupJob = (env: Env) =>
  runStorageCleanup(env, { trigger: "schedule" }).then(
    () => undefined,
    (err) => console.error("storage cleanup failed", err),
  );
