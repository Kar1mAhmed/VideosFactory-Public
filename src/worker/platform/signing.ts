// Signed links for sessions without a dashboard cookie: a Claude session or a Modal job gets a
// URL under /api/dl/<path>/<id> that carries an expiry and an HMAC over purpose, id and expiry.
// Pure: the caller passes the workspace's signing secret (settings' signLink() and checkLink()
// load it). The purpose strings and URL format must never change, because links already handed
// out are checked against them.
import { toBase64Url } from "./crypto";
import { fail } from "./errors";

async function sign(secret: string, purpose: string, id: string, exp: number): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${purpose}:${id}:${exp}`));
  return toBase64Url(new Uint8Array(mac));
}

/** What a signed link is for: `path` defaults to "sounds", where signed links began, `minutes` to 120. */
export interface LinkSpec {
  origin: string;
  purpose: string;
  id: string;
  minutes?: number;
  path?: string;
}

/** A link to /api/dl/<path>/<id> that works for `minutes`. */
export async function signedUrl(secret: string, link: LinkSpec): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + (link.minutes ?? 120) * 60;
  return `${link.origin}/api/dl/${link.path ?? "sounds"}/${link.id}?exp=${exp}&sig=${await sign(secret, link.purpose, link.id, exp)}`;
}

/** The query of a signed link as it came in, to check against a purpose and id. */
export interface LinkCheck {
  purpose: string;
  id: string;
  exp: string | undefined;
  sig: string | undefined;
}

/** Throws 403 unless `sig` is this purpose and id signed, and `exp` has not passed. */
export async function checkSignature(secret: string, check: LinkCheck): Promise<void> {
  const until = Number(check.exp);
  const sig = check.sig;
  if (!sig || !Number.isFinite(until)) throw fail(403, "This link is not valid.");
  if (until < Date.now() / 1000) throw fail(403, "This link has expired. Ask for a new one.");
  const expected = await sign(secret, check.purpose, check.id, until);
  let diff = expected.length ^ sig.length;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ (sig.charCodeAt(i) || 0);
  if (diff !== 0) throw fail(403, "This link is not valid.");
}
