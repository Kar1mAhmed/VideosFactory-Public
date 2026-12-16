// Encryption at rest for the sign-in tokens of connected social accounts (social_accounts
// .access_token_enc and .refresh_token_enc). AES-256-GCM with a fresh 12-byte IV per value; the key
// is SHA-256 of the Worker secret TOKEN_KEY, which lives only in Cloudflare's secret store, never in
// the database, so a copy of the database alone does not give the tokens.
//
// A sealed value is "enc1:<iv>.<ciphertext>" (base64url). Anything else is a plaintext token from
// before encryption: openToken passes it through and the cron seals it (sealStoredTokens). Sealing
// is idempotent, and without TOKEN_KEY a token is stored as it is, so a deploy before the secret is
// set keeps working. Pure: the caller passes env.TOKEN_KEY.
//
// sealSecret / openSecret are the strict form for other secrets kept with the same key (the saved
// passwords of channel accounts): each purpose has its own associated data, so a value sealed for
// one purpose cannot be opened as another, and there is no plaintext fallback: without the key,
// nothing is sealed or opened.
import { fromBase64Url, toBase64Url } from "./crypto";
import { fail } from "./errors";

const PREFIX = "enc1:";
const aadFor = (purpose: string) => new TextEncoder().encode(`videos-factory:${purpose}`);
const AAD = aadFor("social-token");

/** True for a value sealed by sealToken. */
export const isSealed = (value: string | null | undefined): boolean => typeof value === "string" && value.startsWith(PREFIX);

const keys = new Map<string, Promise<CryptoKey>>();
function keyFor(secret: string): Promise<CryptoKey> {
  let key = keys.get(secret);
  if (!key) {
    key = crypto.subtle
      .digest("SHA-256", new TextEncoder().encode(secret))
      .then((raw) => crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]));
    keys.set(secret, key);
  }
  return key;
}

/** The token sealed for storage. Null, empty and already sealed values come back unchanged, and so
 *  does every value when no secret is set (stored as before, sealed later by the cron). */
export async function sealToken<T extends string | null>(secret: string | undefined, value: T): Promise<T> {
  if (!secret || !value || isSealed(value)) return value;
  return (await seal(secret, value, AAD)) as T;
}

async function seal(secret: string, value: string, aad: Uint8Array): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad }, await keyFor(secret), new TextEncoder().encode(value));
  return `${PREFIX}${toBase64Url(iv)}.${toBase64Url(new Uint8Array(data))}`;
}

/** The plain value, or null when the key or the associated data does not match. */
async function open(secret: string, value: string, aad: Uint8Array): Promise<string | null> {
  const [iv, data] = value.slice(PREFIX.length).split(".");
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64Url(iv ?? ""), additionalData: aad },
      await keyFor(secret),
      fromBase64Url(data ?? ""),
    );
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

/** A secret sealed for one purpose (e.g. "channel-password"). Needs the key: a 503 without it. */
export async function sealSecret(secret: string | undefined, value: string, purpose: string): Promise<string> {
  if (!secret) throw fail(503, "Saved passwords are encrypted with the Worker secret TOKEN_KEY, which is not set. Set it in Cloudflare, then save again.");
  return seal(secret, value, aadFor(purpose));
}

/** The plain secret sealed by sealSecret for the same purpose. A 503 when it cannot be opened. */
export async function openSecret(secret: string | undefined, value: string, purpose: string): Promise<string> {
  if (!secret) throw fail(503, "Saved passwords are encrypted with the Worker secret TOKEN_KEY, which is not set. Set it back to the value it had.");
  const plain = isSealed(value) ? await open(secret, value, aadFor(purpose)) : null;
  if (plain === null)
    throw fail(503, "The saved password could not be decrypted: TOKEN_KEY is not the key it was saved with. Restore that key, or save the password again.");
  return plain;
}

/** The plain token from a stored value. A value that was never sealed comes back unchanged. */
export async function openToken<T extends string | null>(secret: string | undefined, value: T): Promise<T> {
  if (!isSealed(value)) return value;
  if (!secret) throw fail(503, "A stored sign-in token is encrypted, but the Worker secret TOKEN_KEY is not set. Set it back to the value it had.");
  const plain = await open(secret, value as string, AAD);
  if (plain === null)
    throw fail(
      503,
      "A stored sign-in token could not be decrypted: TOKEN_KEY is not the key it was encrypted with. Restore that key, or reconnect the account.",
    );
  return plain as T;
}
