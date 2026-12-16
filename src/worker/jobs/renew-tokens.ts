// Cron (every 6 hours): keep Instagram and TikTok tokens alive even when nothing is posted.
import { renewIdleTokens } from "../features/publishing";
import type { Env } from "../platform/env";

export const renewTokensJob = (env: Env) =>
  renewIdleTokens(env).then(
    (r) => {
      if (r.renewed || r.failed) console.log(`token renewal: ${r.renewed} renewed, ${r.failed} failed`);
    },
    (err) => console.error("token renewal failed", err),
  );
