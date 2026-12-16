// Cron (every 6 hours): read the posted videos' stats from the platforms, then compute every
// channel's health so a channel turning amber or red is logged even when nobody opens the page.
import { syncStats } from "../features/analytics";
import { refreshChannelHealth } from "../features/publishing";
import type { Env } from "../platform/env";

export const syncAllStats = (env: Env) =>
  syncStats(env)
    .then(
      (r) => console.log(`stats cron: ${r.channels} channels, ${r.videos} videos${r.errors.length ? `, ${r.errors.length} errors` : ""}`),
      (err) => console.error("stats cron failed", err),
    )
    .then(() => refreshChannelHealth(env))
    .then(
      (n) => console.log(`channel health: ${n} channels`),
      (err) => console.error("channel health failed", err),
    );
