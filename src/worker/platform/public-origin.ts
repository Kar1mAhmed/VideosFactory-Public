// The dashboard's public address on the internet, from the PUBLIC_ORIGIN var (wrangler.jsonc
// "vars"). Needed where an outside service fetches from us by itself (Instagram downloads the video
// from a signed link), so the origin of the request at hand will not do: a cron has none, and in
// local dev it is localhost. Never a host written in code.
import type { Env } from "./env";
import { fail } from "./errors";

/** The https origin PUBLIC_ORIGIN names ("https://example.com"), or null when it is unset or not an https address. */
export function parsePublicOrigin(value: string | undefined): string | null {
  const raw = value?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && url.hostname && !url.username && !url.password ? url.origin : null;
  } catch {
    return null;
  }
}

/** The dashboard's public origin. Throws, saying which variable to set, when it is missing or not https. */
export function publicOrigin(env: Pick<Env, "PUBLIC_ORIGIN">, needs: string): string {
  const origin = parsePublicOrigin(env.PUBLIC_ORIGIN);
  if (!origin)
    throw fail(
      500,
      `${needs} needs the dashboard's public https address. Set PUBLIC_ORIGIN under "vars" in wrangler.jsonc (or in .dev.vars) to it, for example https://your-dashboard.workers.dev.`,
    );
  return origin;
}
