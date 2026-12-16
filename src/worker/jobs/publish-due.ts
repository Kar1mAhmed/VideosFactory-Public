// Cron (every 5 minutes): encrypt any sign-in token still stored in plain form, then post every
// publication that is due and mark the ones stuck posting.
import { runDuePublications, sealStoredTokens } from "../features/publishing";
import type { Env } from "../platform/env";

export const publishDue = (env: Env) =>
  sealStoredTokens(env)
    .then(
      (n) => {
        if (n) console.log(`token encryption: sealed ${n} accounts`);
      },
      (err) => console.error("token encryption failed", err),
    )
    .then(() => runDuePublications(env))
    .then(
      (r) => {
        if (r.ran || r.stuck) console.log(`publish cron: ran ${r.ran}, marked ${r.stuck} stuck`);
      },
      (err) => console.error("publish cron failed", err),
    );
