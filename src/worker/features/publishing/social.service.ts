// Social accounts: any number per platform. Each belongs to one project (the channel it posts
// for); a real platform account (e.g. one YouTube channel id) is stored once, so reconnecting
// it updates the same row. Also keeps the tokens fresh (renewal before posting and by the cron).
import type { OAuthProvider } from "../../../../shared/contracts/publishing";
import { PLATFORMS, type Platform } from "../../../../shared/domain/platforms";
import type { TikTokCreator } from "../../../../shared/domain/tiktok-post";
import { googleConfigured, refreshGoogleToken } from "../../integrations/google";
import { providerConfigured, renewTokens } from "../../integrations/platform-auth";
import { getTikTokCreator } from "../../integrations/tiktok";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { openToken, sealToken } from "../../platform/token-cipher";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { isTemporaryFailure } from "./publications.rules";
import {
  findSocialAccountById,
  findSocialAccountByPlatformId,
  insertSocialAccount,
  listActiveSocialAccounts,
  listIdleRenewableAccounts,
  listProjectSocialAccounts,
  markSocialAccountErrorRow,
  revokeSocialAccountRow,
  updateSocialAccountOwner,
  updateSocialAccountProject,
  updateSocialAccountTokens,
  listProjectPlatforms,
  listConnectedAccountRowsOn,
  setSocialAccountStatsSynced,
  listUnsealedTokenRows,
  replaceTokenColumns,
  type SocialAccountRow,
} from "./social.repo";

export type { SocialAccountRow } from "./social.repo";

const isPlatform = (v: unknown): v is Platform => PLATFORMS.some((p) => p === v);

/** One project's accounts (or all), and which sign-in buttons can work. */
export interface SocialAccountsOverview {
  accounts: SocialAccountRow[];
  googleReady: boolean;
  oauthReady: Record<OAuthProvider, boolean>;
}

/** One project's accounts (or all), and which sign-in buttons can work. */
/** The accounts of one project, or of all; `projectIds` limits them to those projects (a creator's own). */
export async function socialAccountsOverview(env: Env, projectId: string | undefined, projectIds?: string[]): Promise<SocialAccountsOverview> {
  const found = projectId ? await listProjectSocialAccounts(env.DB, projectId) : await listActiveSocialAccounts(env.DB);
  const accounts = projectIds ? found.filter((a) => projectIds.includes(a.project_id)) : found;
  return {
    accounts,
    googleReady: googleConfigured(env),
    // Which "Connect with ..." buttons can work (their secrets are set).
    oauthReady: { facebook: providerConfigured(env, "facebook"), instagram: providerConfigured(env, "instagram"), tiktok: providerConfigured(env, "tiktok") },
  };
}

export async function getSocialAccountRow(env: Env, id: string): Promise<SocialAccountRow> {
  const row = await findSocialAccountById(env.DB, id);
  if (!row) throw fail(404, `No social account with id "${id}".`);
  return row;
}

// Add or connect an account. If the platform account id is already known, that row is updated
// instead of adding a second one. `moveExisting` decides where a known, live account ends up:
// true moves it to `projectId` (the person named this one account for this project); false keeps
// it in its project. A revoked account always comes back in `projectId`.
async function upsertSocialAccount(
  env: Env,
  projectId: string,
  platform: unknown,
  data: { displayName?: string; platformAccountId?: string; scope?: string; connectedBy?: string },
  moveExisting = true,
): Promise<SocialAccountRow> {
  if (!isPlatform(platform)) throw fail(400, "Platform must be youtube, tiktok, instagram or facebook.");
  const platformAccountId = text(data.platformAccountId, 200);
  const existing = platformAccountId ? await findSocialAccountByPlatformId(env.DB, platform, platformAccountId) : null;
  const ts = now();
  if (existing) {
    await updateSocialAccountOwner(env.DB, existing.id, {
      projectId,
      moveLive: moveExisting,
      displayName: text(data.displayName, 200) || existing.display_name,
      scope: data.scope ?? existing.scope,
      connectedBy: text(data.connectedBy, 200) || existing.connected_by,
      updatedAt: ts,
    });
    return getSocialAccountRow(env, existing.id);
  }
  const id = newId("soc");
  await insertSocialAccount(env.DB, {
    id,
    projectId,
    platform,
    displayName: text(data.displayName, 200),
    platformAccountId,
    scope: data.scope ?? "",
    connectedBy: text(data.connectedBy, 200),
    createdAt: ts,
  });
  return getSocialAccountRow(env, id);
}

/** POST /api/social-accounts: an account added by hand, logged. */
export async function addSocialAccount(
  env: Env,
  input: { projectId: string; platform: unknown; displayName?: string; platformAccountId?: string; scope?: string },
  actor: Actor,
): Promise<SocialAccountRow> {
  if (!input.projectId) throw fail(400, "Provide a projectId.");
  const account = await upsertSocialAccount(env, input.projectId, input.platform, {
    displayName: input.displayName,
    platformAccountId: input.platformAccountId,
    scope: input.scope,
    connectedBy: actor.name,
  });
  await logActivity(env, actor, { action: "created", entityType: "settings", summary: `Connected ${String(input.platform)} account ${account.display_name}` });
  return account;
}

// Connect (or reconnect) a platform account with fresh tokens, e.g. after a sign-in.
//
// Which project a known account ends up in (`options.moveExisting`):
//  - false: a sign-in that can grant many accounts at once (Facebook: every Page and its
//    Instagram). Reconnecting from project X must not pull Pages out of the projects they were
//    placed in, so a live known account stays put; only new accounts (and revoked ones coming
//    back) get X. Moving is an explicit action: PATCH /api/social-accounts/:id.
//  - true (default): the person picked ONE account for this project (YouTube "Connect a channel
//    I own", a connect link, a single TikTok/Instagram sign-in), so it moves here.
export async function connectAccount(
  env: Env,
  projectId: string,
  platform: Platform,
  data: {
    displayName: string;
    platformAccountId: string;
    connectedBy: string;
    tokens: { accessToken: string; refreshToken?: string; expiresInSeconds?: number; scope?: string };
  },
  options: { moveExisting?: boolean } = {},
): Promise<SocialAccountRow> {
  const account = await upsertSocialAccount(env, projectId, platform, data, options.moveExisting ?? true);
  return storeSocialTokens(env, account.id, { ...data.tokens, displayName: data.displayName, platformAccountId: data.platformAccountId });
}

// Move an account to another project.
async function moveSocialAccount(env: Env, id: string, projectId: string): Promise<SocialAccountRow> {
  const row = await getSocialAccountRow(env, id);
  await updateSocialAccountProject(env.DB, row.id, projectId, now());
  return getSocialAccountRow(env, row.id);
}

/** PATCH /api/social-accounts/:id: move the account to the project given by id or slug, logged. */
export async function moveSocialAccountToProject(env: Env, id: string, projectRef: string, actor: Actor): Promise<SocialAccountRow> {
  const project = await getProjectRow(env, projectRef);
  const account = await moveSocialAccount(env, id, project.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "settings",
    summary: `Moved ${account.platform} account ${account.display_name} to ${project.name}`,
  });
  return account;
}

interface TokensInput {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  scope?: string;
  displayName?: string;
  platformAccountId?: string;
}

async function storeSocialTokens(env: Env, id: string, tokens: TokensInput): Promise<SocialAccountRow> {
  const row = await getSocialAccountRow(env, id);
  const expiresAt = tokens.expiresInSeconds ? new Date(Date.now() + tokens.expiresInSeconds * 1000).toISOString() : row.token_expires_at;
  const ts = now();
  // Tokens are stored sealed (encrypted with TOKEN_KEY); the kept refresh token may already be.
  await updateSocialAccountTokens(env.DB, id, {
    accessToken: await sealToken(env.TOKEN_KEY, tokens.accessToken),
    refreshToken: await sealToken(env.TOKEN_KEY, tokens.refreshToken ?? row.refresh_token_enc),
    expiresAt,
    scope: tokens.scope ?? row.scope,
    displayName: tokens.displayName ? text(tokens.displayName, 200) : row.display_name,
    platformAccountId: tokens.platformAccountId ? text(tokens.platformAccountId, 200) : row.platform_account_id,
    connectedAt: row.connected_at ?? ts,
    updatedAt: ts,
  });
  return getSocialAccountRow(env, id);
}

/** POST /api/social-accounts/:id/tokens: tokens pasted by an admin, logged. */
export async function saveSocialTokens(
  env: Env,
  id: string,
  input: Omit<TokensInput, "accessToken"> & { accessToken?: string },
  actor: Actor,
): Promise<SocialAccountRow> {
  if (!input.accessToken) throw fail(400, "Provide accessToken.");
  const account = await storeSocialTokens(env, id, { ...input, accessToken: input.accessToken });
  await logActivity(env, actor, { action: "saved", entityType: "settings", summary: `Stored tokens for ${account.platform} account ${account.display_name}` });
  return account;
}

async function revokeSocialAccount(env: Env, id: string): Promise<void> {
  const row = await getSocialAccountRow(env, id);
  await revokeSocialAccountRow(env.DB, row.id, now());
}

/** DELETE /api/social-accounts/:id: forget the tokens and hide the account, logged. */
export async function disconnectSocialAccount(env: Env, id: string, actor: Actor): Promise<void> {
  const row = await getSocialAccountRow(env, id);
  await revokeSocialAccount(env, row.id);
  await logActivity(env, actor, { action: "archived", entityType: "settings", summary: `Disconnected ${row.platform} account ${row.display_name}` });
}

// How early to renew before a token expires, so an upload never starts with a dying token.
// YouTube and TikTok access tokens live 1-2 hours; Instagram's live 60 days and are renewed
// in the last 10 (the stats cron calls this too, so an account that is never posted to still
// stays connected).
const RENEW_MARGIN_MS: Partial<Record<Platform, number>> = {
  youtube: 5 * 60 * 1000,
  tiktok: 5 * 60 * 1000,
  instagram: 10 * 86400 * 1000,
};

const PLATFORM_NAME: Record<Platform, string> = { youtube: "Google", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook" };

/** The account with its tokens decrypted, for a call to the platform. The only way a token
 *  leaves the database in plain form: never return this row from the API. */
async function openAccount(env: Env, row: SocialAccountRow): Promise<SocialAccountRow> {
  return {
    ...row,
    access_token_enc: await openToken(env.TOKEN_KEY, row.access_token_enc),
    refresh_token_enc: await openToken(env.TOKEN_KEY, row.refresh_token_enc),
  };
}

// Return the account with a working access token (decrypted, for the platform call), renewing it
// first when it is about to expire. On failure the account is marked as needing attention and the
// error is thrown.
export async function freshAccessToken(env: Env, row: SocialAccountRow, force = false): Promise<SocialAccountRow> {
  const account = await openAccount(env, row);
  const margin = RENEW_MARGIN_MS[account.platform];
  if (margin === undefined) return account; // Facebook Page tokens do not expire on a timer
  if (account.platform !== "instagram" && !account.refresh_token_enc) return account; // pasted token: nothing to renew with
  if (account.platform === "instagram" && !account.token_expires_at) return account;
  const expires = account.token_expires_at ? Date.parse(account.token_expires_at) : 0;
  if (!force && account.access_token_enc && expires - Date.now() > margin) return account;
  const label = PLATFORM_NAME[account.platform];
  let tokens;
  try {
    tokens =
      account.platform === "youtube"
        ? await refreshGoogleToken(env, account.refresh_token_enc ?? "")
        : await renewTokens(env, account.platform, account.access_token_enc ?? "", account.refresh_token_enc);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    // The platform did not answer (a 5xx, a rate limit, the network): the account is fine and the
    // next try renews it, so it is not marked as needing a reconnect.
    if (isTemporaryFailure(message)) throw new Error(`The ${label} token could not be renewed right now; it will be tried again. ${message}`);
    // The person revoked access or the renewal window passed: only a reconnect fixes it.
    const hint = /invalid_grant|invalid|expired|190/i.test(message) ? ` Reconnect the account with ${label}.` : "";
    await markSocialAccountError(env, account.id, `Could not renew the ${label} token: ${message}${hint}`);
    throw new Error(`Could not renew the ${label} token.${hint} ${message}`);
  }
  await storeSocialTokens(env, account.id, tokens);
  return openAccount(env, await getSocialAccountRow(env, account.id));
}

/** Encrypts every token still stored in plain form (rows from before encryption). Does nothing
 *  until TOKEN_KEY is set. Run by the publish cron, so old rows are sealed within minutes. */
export async function sealStoredTokens(env: Env): Promise<number> {
  if (!env.TOKEN_KEY) return 0;
  let sealed = 0;
  for (const row of await listUnsealedTokenRows(env.DB)) {
    const read = { access: row.access_token_enc, refresh: row.refresh_token_enc };
    const next = { access: await sealToken(env.TOKEN_KEY, read.access), refresh: await sealToken(env.TOKEN_KEY, read.refresh) };
    if ((await replaceTokenColumns(env.DB, row.id, read, next)).meta.changes) sealed += 1;
  }
  return sealed;
}

// Keep long-lived tokens alive even when nothing is posted (called by the stats cron).
// Instagram: renew within 10 days of expiry. TikTok: the 180-day refresh token is
// replaced on every refresh, so refresh once a week.
export async function renewIdleTokens(env: Env): Promise<{ renewed: number; failed: number }> {
  const weekAgo = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
  const soon = new Date(Date.now() + 10 * 86400 * 1000).toISOString();
  const rows = await listIdleRenewableAccounts(env.DB, soon, weekAgo);
  let renewed = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await freshAccessToken(env, row, true);
      renewed += 1;
    } catch {
      failed += 1; // recorded on the account by freshAccessToken
    }
  }
  return { renewed, failed };
}

export async function markSocialAccountError(env: Env, id: string, message: string): Promise<void> {
  await markSocialAccountErrorRow(env.DB, id, message.slice(0, 500), now());
}

/** The platforms a project posts to: those it has a connected (not revoked) account on. */
export const projectPlatforms = (env: Env, projectId: string): Promise<Platform[]> => listProjectPlatforms(env.DB, projectId);

/** Connected accounts on the given platforms, all or one project's (the stats sync reads them). */
export const listConnectedAccountsOn = (env: Env, platforms: Platform[], projectId?: string): Promise<SocialAccountRow[]> =>
  listConnectedAccountRowsOn(env.DB, platforms, projectId);

/** Records a stats sync of an account: when, and the error ("" when it worked). */
export const setStatsSynced = async (env: Env, accountId: string, sync: { at: string; error: string }): Promise<void> =>
  void (await setSocialAccountStatsSynced(env.DB, accountId, sync.at, sync.error));

/** GET /api/social-accounts/:id/tiktok-creator: the TikTok account as TikTok reports it now, for
 *  the send dialog (its name, the audiences it can post to, what it has turned off). TikTok's
 *  posting rules ask for it before every post. */
export async function tiktokCreatorOf(env: Env, id: string): Promise<TikTokCreator> {
  const row = await getSocialAccountRow(env, id);
  if (row.platform !== "tiktok") throw fail(400, "That account is not a TikTok account.");
  const account = await freshAccessToken(env, row);
  if (!account.access_token_enc) throw fail(409, "This TikTok account has no sign-in. Connect it again on the Distribution tab.");
  try {
    return await getTikTokCreator(account.access_token_enc);
  } catch (err) {
    throw fail(502, err instanceof Error ? err.message : String(err));
  }
}
