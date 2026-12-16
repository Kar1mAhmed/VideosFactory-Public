// SQL for connect links (table connect_invites): only the hash of each link's token is stored.
import type { Platform } from "../../../../shared/domain/platforms";
import { all, first, run } from "../../platform/db";

export interface InviteRow {
  id: string;
  token_hash: string;
  project_id: string;
  platform: Platform;
  label: string;
  created_by: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  use_count: number;
  last_used_at: string | null;
  project_name?: string;
}

const SELECT = "SELECT i.*, p.name AS project_name FROM connect_invites i JOIN projects p ON p.id = i.project_id";

interface NewInvite {
  id: string;
  tokenHash: string;
  projectId: string;
  label: string;
  createdBy: string;
  createdAt: string;
  expiresAt: string;
}

/** Connect links are for YouTube only (Google sign-in). */
export const insertInvite = (db: D1Database, i: NewInvite) =>
  run(
    db,
    "INSERT INTO connect_invites (id, token_hash, project_id, platform, label, created_by, created_at, expires_at) VALUES (?, ?, ?, 'youtube', ?, ?, ?, ?)",
    i.id,
    i.tokenHash,
    i.projectId,
    i.label,
    i.createdBy,
    i.createdAt,
    i.expiresAt,
  );

export const findInviteById = (db: D1Database, id: string) => first<InviteRow>(db, `${SELECT} WHERE i.id = ?`, id);

export const findInviteByTokenHash = (db: D1Database, tokenHash: string) => first<InviteRow>(db, `${SELECT} WHERE i.token_hash = ?`, tokenHash);

/** Links that expire after `since`, newest first, at most 100; one project's or all. */
export const listInvitesSince = (db: D1Database, since: string, projectId?: string) =>
  projectId
    ? all<InviteRow>(db, `${SELECT} WHERE i.expires_at > ? AND i.project_id = ? ORDER BY i.created_at DESC LIMIT 100`, since, projectId)
    : all<InviteRow>(db, `${SELECT} WHERE i.expires_at > ? ORDER BY i.created_at DESC LIMIT 100`, since);

export const revokeInvite = (db: D1Database, id: string, at: string) =>
  run(db, "UPDATE connect_invites SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL", at, id);

export const countInviteUse = (db: D1Database, id: string, at: string) =>
  run(db, "UPDATE connect_invites SET use_count = use_count + 1, last_used_at = ? WHERE id = ?", at, id);
