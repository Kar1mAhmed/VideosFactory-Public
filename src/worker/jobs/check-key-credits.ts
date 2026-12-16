// Cron (every 6 hours): ask ElevenLabs how many credits each key has left, so the Configuration
// page, the briefs and the sessions see fresh numbers.
import { refreshAllCredits } from "../features/settings";
import type { Env } from "../platform/env";

export const checkKeyCreditsJob = (env: Env) =>
  refreshAllCredits(env, "schedule").then(
    (r) => {
      if (r.failed) console.log(`key credits: ${r.checked} checked, ${r.failed} failed`);
    },
    (err) => console.error("key credit check failed", err),
  );
