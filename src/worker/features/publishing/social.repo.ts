// SQL for social accounts: the platform accounts (channels, Pages) each project posts to, with
// their tokens. access_token_enc and refresh_token_enc hold the tokens sealed with TOKEN_KEY
// (platform/token-cipher.ts): social.service seals before every write and opens them in
// freshAccessToken. Rows from before encryption hold plaintext until the cron seals them.
import type { SocialAccountStatus } from "../../../../shared/contracts/publishing";
import type { Platform } from "../../../../shared/domain/platforms";
import { all, first, run } from "../../platform/db";

export interface SocialAccountRow {
  id: string;
  project_id: string;
  platform: Platform;
  display_name: string;
  platform_account_id: string;
  access_token_enc: string | null;
  refresh_token_enc: string | null;
  token_expires_at: string | null;
  scope: string;
  status: SocialAccountStatus;
  error_message: string;
  connected_at: string | null;
  connected_by: string;
  stats_synced_at?: string | null;
  stats_error?: string;
  created_at: string;
  updated_at: string;
  project_name?: string;
}

/** The few columns publishing needs to show and pick channels. */
export interface AccountBriefRow {
  id: string;
  project_id: string;
  platform: Platform;
  display_name: string;
  status: string;
}

const ACCOUNT_SELECT = "SELECT a.*, p.name AS project_name FROM social_accounts a JOIN projects p ON p.id = a.project_id";

export const listProjectSocialAccounts = (db: D1Database, projectId: string) =>
  all<SocialAccountRow>(db, `${ACCOUNT_SELECT} WHERE a.project_id = ? AND a.status != 'revoked' ORDER BY a.platform ASC, a.display_name ASC`, projectId);

export const listActiveSocialAccounts = (db: D1Database) =>
  all<SocialAccountRow>(db, `${ACCOUNT_SELECT} WHERE a.status != 'revoked' ORDER BY a.platform ASC, p.name ASC, a.display_name ASC`);

export const findSocialAccountById = (db: D1Database, id: string) => first<SocialAccountRow>(db, `${ACCOUNT_SELECT} WHERE a.id = ?`, id);

/** The row for a real platform account, revoked ones included (so reconnecting reuses it). */
export const findSocialAccountByPlatformId = (db: D1Database, platform: Platform, platformAccountId: string) =>
  first<SocialAccountRow>(db, `${ACCOUNT_SELECT} WHERE a.platform = ? AND a.platform_account_id = ?`, platform, platformAccountId);

/** The account a publication is created for: its platform, name and status. */
export const findSocialAccountBrief = (db: D1Database, id: string) =>
  first<{ platform: Platform; display_name: string; status: string }>(db, "SELECT platform, display_name, status FROM social_accounts WHERE id = ?", id);

/** Every channel a video can be posted to (connected, or connected with a token problem). */
export const listPostableAccounts = (db: D1Database) =>
  all<AccountBriefRow>(db, "SELECT id, project_id, platform, display_name, status FROM social_accounts WHERE status IN ('connected', 'error')");

interface SocialAccountOwner {
  projectId: string;
  /** Move a live account to `projectId`; false leaves it where it is. A revoked account always goes to `projectId`. */
  moveLive: boolean;
  displayName: string;
  scope: string;
  connectedBy: string;
  updatedAt: string;
}

/** Updates a known account. A revoked one comes back as pending in `projectId`; a live one moves there only when `moveLive`. */
export const updateSocialAccountOwner = (db: D1Database, id: string, o: SocialAccountOwner) =>
  run(
    db,
    "UPDATE social_accounts SET project_id = CASE WHEN ? = 1 OR status = 'revoked' THEN ? ELSE project_id END, display_name = ?, scope = ?, connected_by = ?, status = CASE WHEN status = 'revoked' THEN 'pending' ELSE status END, updated_at = ? WHERE id = ?",
    o.moveLive ? 1 : 0,
    o.projectId,
    o.displayName,
    o.scope,
    o.connectedBy,
    o.updatedAt,
    id,
  );

interface NewSocialAccount {
  id: string;
  projectId: string;
  platform: Platform;
  displayName: string;
  platformAccountId: string;
  scope: string;
  connectedBy: string;
  createdAt: string;
}

export const insertSocialAccount = (db: D1Database, a: NewSocialAccount) =>
  run(
    db,
    `INSERT INTO social_accounts (id, project_id, platform, display_name, platform_account_id, scope, status, error_message, connected_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 'pending', '', ?, ?, ?)`,
    a.id,
    a.projectId,
    a.platform,
    a.displayName,
    a.platformAccountId,
    a.scope,
    a.connectedBy,
    a.createdAt,
    a.createdAt,
  );

export const updateSocialAccountProject = (db: D1Database, id: string, projectId: string, updatedAt: string) =>
  run(db, "UPDATE social_accounts SET project_id = ?, updated_at = ? WHERE id = ?", projectId, updatedAt, id);

interface StoredTokens {
  accessToken: string;
  refreshToken: string | null;
  expiresAt: string | null;
  scope: string;
  displayName: string;
  platformAccountId: string;
  connectedAt: string;
  updatedAt: string;
}

/** Stores fresh tokens and marks the account connected. */
export const updateSocialAccountTokens = (db: D1Database, id: string, t: StoredTokens) =>
  run(
    db,
    `UPDATE social_accounts SET
       access_token_enc = ?, refresh_token_enc = ?, token_expires_at = ?,
       scope = ?, display_name = ?, platform_account_id = ?,
       status = 'connected', error_message = '', connected_at = ?, updated_at = ?
     WHERE id = ?`,
    t.accessToken,
    t.refreshToken,
    t.expiresAt,
    t.scope,
    t.displayName,
    t.platformAccountId,
    t.connectedAt,
    t.updatedAt,
    id,
  );

export const revokeSocialAccountRow = (db: D1Database, id: string, updatedAt: string) =>
  run(db, "UPDATE social_accounts SET status = 'revoked', access_token_enc = NULL, refresh_token_enc = NULL, updated_at = ? WHERE id = ?", updatedAt, id);

export const markSocialAccountErrorRow = (db: D1Database, id: string, message: string, updatedAt: string) =>
  run(db, "UPDATE social_accounts SET status = 'error', error_message = ?, updated_at = ? WHERE id = ?", message, updatedAt, id);

/** Connected accounts whose long-lived tokens need renewing: Instagram tokens expiring before
 *  `soon`, TikTok accounts with a refresh token not touched since `weekAgo`. */
export const listIdleRenewableAccounts = (db: D1Database, soon: string, weekAgo: string) =>
  all<SocialAccountRow>(
    db,
    `SELECT * FROM social_accounts WHERE status = 'connected' AND (
       (platform = 'instagram' AND token_expires_at IS NOT NULL AND token_expires_at < ?)
       OR (platform = 'tiktok' AND refresh_token_enc IS NOT NULL AND refresh_token_enc <> '' AND updated_at < ?))`,
    soon,
    weekAgo,
  );

/** The platforms a project has a connected (not revoked) account on. */
export const listProjectPlatforms = async (db: D1Database, projectId: string): Promise<Platform[]> =>
  (await all<{ platform: Platform }>(db, "SELECT DISTINCT platform FROM social_accounts WHERE project_id = ? AND status != 'revoked'", projectId)).map(
    (r) => r.platform,
  );

/** Connected accounts on the given platforms, all or one project's (the stats sync). */
export const listConnectedAccountRowsOn = (db: D1Database, platforms: Platform[], projectId?: string) =>
  all<SocialAccountRow>(
    db,
    `SELECT * FROM social_accounts WHERE status = 'connected' AND platform IN (${platforms.map(() => "?").join(", ")})${projectId ? " AND project_id = ?" : ""} ORDER BY platform, display_name`,
    ...platforms,
    ...(projectId ? [projectId] : []),
  );

/** Accounts with a token stored unsealed (from before encryption, or saved while TOKEN_KEY was unset). */
export const listUnsealedTokenRows = (db: D1Database) =>
  all<Pick<SocialAccountRow, "id" | "access_token_enc" | "refresh_token_enc">>(
    db,
    `SELECT id, access_token_enc, refresh_token_enc FROM social_accounts
     WHERE (access_token_enc <> '' AND access_token_enc NOT LIKE 'enc1:%') OR (refresh_token_enc <> '' AND refresh_token_enc NOT LIKE 'enc1:%')`,
  );

/** Replaces an account's stored tokens with their sealed form, only while they are still the
 *  values read (a renewal in between wins). updated_at is left alone: it times the TikTok renewal. */
export const replaceTokenColumns = (
  db: D1Database,
  id: string,
  read: { access: string | null; refresh: string | null },
  sealed: { access: string | null; refresh: string | null },
) =>
  run(
    db,
    "UPDATE social_accounts SET access_token_enc = ?, refresh_token_enc = ? WHERE id = ? AND access_token_enc IS ? AND refresh_token_enc IS ?",
    sealed.access,
    sealed.refresh,
    id,
    read.access,
    read.refresh,
  );

/** When the stats of an account were last read, and why it failed ("" when it worked). */
export const setSocialAccountStatsSynced = (db: D1Database, accountId: string, at: string, error: string) =>
  run(db, "UPDATE social_accounts SET stats_synced_at = ?, stats_error = ? WHERE id = ?", at, error, accountId);
