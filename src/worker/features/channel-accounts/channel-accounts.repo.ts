// SQL of the channel accounts (this feature owns channel_accounts and channel_account_audit,
// migration 0044). The list and record queries never select password_enc: they say only whether
// one is saved. The sealed password is read by one query, findSealedPassword, for the reveal.
// The project's name and the linked social account are joined read-only for display.
import type { ChannelAccountPlatform, PasswordAuditAction } from "../../../../shared/contracts/channel-accounts";
import { all, first, run } from "../../platform/db";

/** An account as it is shown: everything but the sealed password. */
export interface ChannelAccountRow {
  id: string;
  platform: ChannelAccountPlatform;
  channel: string;
  email: string;
  username: string;
  phone: string;
  notes: string;
  has_password: number;
  password_changed_at: string | null;
  project_id: string | null;
  project_name: string | null;
  social_account_id: string | null;
  social_platform: string | null;
  social_display_name: string | null;
  social_status: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

const SELECT = `SELECT a.id, a.platform, a.channel, a.email, a.username, a.phone, a.notes,
    CASE WHEN a.password_enc IS NULL THEN 0 ELSE 1 END AS has_password, a.password_changed_at,
    a.project_id, p.name AS project_name,
    a.social_account_id, s.platform AS social_platform, s.display_name AS social_display_name, s.status AS social_status,
    a.created_by, a.created_at, a.updated_at
  FROM channel_accounts a LEFT JOIN projects p ON p.id = a.project_id LEFT JOIN social_accounts s ON s.id = a.social_account_id`;

const ORDER = "ORDER BY COALESCE(p.name, '') COLLATE NOCASE, a.platform, a.channel COLLATE NOCASE, a.created_at";

export function listChannelAccountRows(db: D1Database, projectId: string | null): Promise<ChannelAccountRow[]> {
  if (projectId) return all<ChannelAccountRow>(db, `${SELECT} WHERE a.archived_at IS NULL AND a.project_id = ? ${ORDER}`, projectId);
  return all<ChannelAccountRow>(db, `${SELECT} WHERE a.archived_at IS NULL ${ORDER}`);
}

export const findChannelAccountRow = (db: D1Database, id: string) => first<ChannelAccountRow>(db, `${SELECT} WHERE a.id = ? AND a.archived_at IS NULL`, id);

/** The sealed password of one account (null when none is saved). Read only to reveal it. */
export const findSealedPassword = async (db: D1Database, id: string): Promise<string | null> =>
  (await first<{ password_enc: string | null }>(db, "SELECT password_enc FROM channel_accounts WHERE id = ? AND archived_at IS NULL", id))?.password_enc ??
  null;

export interface ChannelAccountFields {
  platform: ChannelAccountPlatform;
  channel: string;
  email: string;
  username: string;
  phone: string;
  notes: string;
  projectId: string | null;
  socialAccountId: string | null;
}

export const insertChannelAccount = (db: D1Database, a: ChannelAccountFields & { id: string; passwordEnc: string | null; createdBy: string; at: string }) =>
  run(
    db,
    `INSERT INTO channel_accounts (id, platform, channel, email, username, phone, notes, password_enc, password_changed_at, project_id, social_account_id, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    a.id,
    a.platform,
    a.channel,
    a.email,
    a.username,
    a.phone,
    a.notes,
    a.passwordEnc,
    a.passwordEnc ? a.at : null,
    a.projectId,
    a.socialAccountId,
    a.createdBy,
    a.at,
    a.at,
  );

export const updateChannelAccountRow = (db: D1Database, a: ChannelAccountFields & { id: string; at: string }) =>
  run(
    db,
    `UPDATE channel_accounts SET platform = ?, channel = ?, email = ?, username = ?, phone = ?, notes = ?, project_id = ?, social_account_id = ?, updated_at = ?
     WHERE id = ?`,
    a.platform,
    a.channel,
    a.email,
    a.username,
    a.phone,
    a.notes,
    a.projectId,
    a.socialAccountId,
    a.at,
    a.id,
  );

/** Saves a new sealed password, or removes it (null). */
export const updateSealedPassword = (db: D1Database, id: string, passwordEnc: string | null, at: string) =>
  run(db, "UPDATE channel_accounts SET password_enc = ?, password_changed_at = ?, updated_at = ? WHERE id = ?", passwordEnc, at, at, id);

/** Removes an account from the lists; its sealed password goes with it. The audit log stays. */
export const archiveChannelAccountRow = (db: D1Database, id: string, at: string) =>
  run(db, "UPDATE channel_accounts SET archived_at = ?, password_enc = NULL, updated_at = ? WHERE id = ?", at, at, id);

export const insertPasswordAudit = (db: D1Database, e: { id: string; accountId: string; userId: string; action: PasswordAuditAction; at: string }) =>
  run(db, "INSERT INTO channel_account_audit (id, account_id, user_id, action, at) VALUES (?, ?, ?, ?, ?)", e.id, e.accountId, e.userId, e.action, e.at);

export interface PasswordAuditRow {
  id: string;
  action: PasswordAuditAction;
  at: string;
  user_id: string;
  user_name: string | null;
  account_id: string;
  platform: ChannelAccountPlatform | null;
  channel: string | null;
  email: string | null;
  username: string | null;
  project_id: string | null;
}

const AUDIT_SELECT = `SELECT l.id, l.action, l.at, l.user_id, u.name AS user_name, l.account_id,
    a.platform, a.channel, a.email, a.username, a.project_id
  FROM channel_account_audit l LEFT JOIN users u ON u.id = l.user_id LEFT JOIN channel_accounts a ON a.id = l.account_id`;

/** The newest entries, of one project's accounts when an id is given. */
export function listPasswordAuditRows(db: D1Database, projectId: string | null, limit: number): Promise<PasswordAuditRow[]> {
  if (projectId) return all<PasswordAuditRow>(db, `${AUDIT_SELECT} WHERE a.project_id = ? ORDER BY l.at DESC, l.rowid DESC LIMIT ?`, projectId, limit);
  return all<PasswordAuditRow>(db, `${AUDIT_SELECT} ORDER BY l.at DESC, l.rowid DESC LIMIT ?`, limit);
}
