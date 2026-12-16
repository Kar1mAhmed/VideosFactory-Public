// The workspace's secret for signed links (platform/signing.ts), kept in the settings table and
// made the first time a link is signed or checked. signLink() and checkLink() are what the
// features call: the platform functions with the secret loaded.
import { randomToken } from "../../platform/crypto";
import type { Env } from "../../platform/env";
import { type LinkCheck, type LinkSpec, checkSignature, signedUrl } from "../../platform/signing";
import { now } from "../../platform/time";
import { findSetting, insertSettingIfMissing } from "./settings.repo";

const SIGNING_KEY = "file_signing_key";

/** The signing secret, created (32 random bytes, base64url) the first time it is needed. */
async function signingSecret(env: Env): Promise<string> {
  await insertSettingIfMissing(env.DB, SIGNING_KEY, randomToken(32), now());
  const row = await findSetting(env.DB, SIGNING_KEY);
  // Written just above when it was missing. Were it gone anyway, "" makes every link invalid.
  return row?.value ?? "";
}

/** A signed link to /api/dl/<path>/<id>. */
export const signLink = async (env: Env, link: LinkSpec): Promise<string> => signedUrl(await signingSecret(env), link);

/** Throws 403 unless the link's signature and expiry are valid for this purpose and id. */
export const checkLink = async (env: Env, check: LinkCheck): Promise<void> => checkSignature(await signingSecret(env), check);
