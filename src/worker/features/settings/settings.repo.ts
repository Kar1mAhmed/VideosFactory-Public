// SQL of workspace settings (the settings table: key and value) and of Claude's access tokens
// (api_tokens: only a hash of the token and its first characters are stored).
import { all, first, run } from "../../platform/db";

export interface AccessTokenRow {
  id: string;
  name: string;
  prefix: string;
  created_at: string;
  last_used_at: string | null;
  owner_id?: string | null;
  owner_name?: string | null;
}

export const findSetting = (db: D1Database, key: string) => first<{ value: string }>(db, "SELECT value FROM settings WHERE key = ?", key);

/** A setting with who last saved it (null when written by the system). */
export const findSettingWithAuthor = (db: D1Database, key: string) =>
  first<{ value: string; updated_by: string | null }>(db, "SELECT value, updated_by FROM settings WHERE key = ?", key);

export const upsertSetting = (db: D1Database, s: { key: string; value: string; updatedBy: string | null; at: string }) =>
  run(
    db,
    "INSERT INTO settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at",
    s.key,
    s.value,
    s.updatedBy,
    s.at,
  );

const TOKEN_LIST =
  "SELECT t.id, t.name, t.prefix, t.created_at, t.last_used_at, t.owner_id, u.name AS owner_name FROM api_tokens t LEFT JOIN users u ON u.id = t.owner_id WHERE t.revoked_at IS NULL";

/** Tokens that still work, newest first; with an owner, only the tokens that work for that person. */
export const listLiveTokens = (db: D1Database, ownerId?: string) =>
  ownerId
    ? all<AccessTokenRow>(db, `${TOKEN_LIST} AND t.owner_id = ? ORDER BY t.created_at DESC`, ownerId)
    : all<AccessTokenRow>(db, `${TOKEN_LIST} ORDER BY t.created_at DESC`);

export const insertToken = (
  db: D1Database,
  t: { id: string; name: string; tokenHash: string; prefix: string; createdBy: string | null; ownerId: string | null; at: string },
) =>
  run(
    db,
    "INSERT INTO api_tokens (id, name, token_hash, prefix, created_by, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    t.id,
    t.name,
    t.tokenHash,
    t.prefix,
    t.createdBy,
    t.ownerId,
    t.at,
  );

/** A live token as the MCP endpoint signs in with it: who it works for, and whether that person is a creator. */
export interface LiveTokenRow {
  id: string;
  name: string;
  owner_id: string | null;
  owner_name: string | null;
  owner_kind: "team" | "creator" | null;
  owner_active: number | null;
  owner_claude_access: number | null;
}

/** A live (not revoked) token by the SHA-256 of its secret, with the person it works for. */
export const findLiveTokenByHash = (db: D1Database, tokenHash: string) =>
  first<LiveTokenRow>(
    db,
    "SELECT t.id, t.name, t.owner_id, u.name AS owner_name, u.kind AS owner_kind, u.is_active AS owner_active, u.claude_access AS owner_claude_access FROM api_tokens t LEFT JOIN users u ON u.id = t.owner_id WHERE t.token_hash = ? AND t.revoked_at IS NULL",
    tokenHash,
  );

/** The person a token works for (revoked tokens too), or null. */
export const findTokenOwnerRow = (db: D1Database, id: string) => first<{ owner_id: string | null }>(db, "SELECT owner_id FROM api_tokens WHERE id = ?", id);

export const findTokenCreatorRow = (db: D1Database, id: string) =>
  first<{ created_by: string | null }>(db, "SELECT created_by FROM api_tokens WHERE id = ?", id);

export const stampTokenUse = (db: D1Database, id: string, at: string) => run(db, "UPDATE api_tokens SET last_used_at = ? WHERE id = ?", at, id);

/** Adds a setting written by the system, unless the key already has a value. */
export const insertSettingIfMissing = (db: D1Database, key: string, value: string, at: string) =>
  run(db, "INSERT OR IGNORE INTO settings (key, value, updated_by, updated_at) VALUES (?, ?, NULL, ?)", key, value, at);

export const deleteSetting = (db: D1Database, key: string) => run(db, "DELETE FROM settings WHERE key = ?", key);

/** A person on the team, to check an owner before it is saved. */
export const findUserRow = (db: D1Database, id: string) => first<{ id: string }>(db, "SELECT id FROM users WHERE id = ?", id);

/** Sets (or clears, with null) the person a live token works for. */
export const setTokenOwner = (db: D1Database, id: string, ownerId: string | null) =>
  run(db, "UPDATE api_tokens SET owner_id = ? WHERE id = ? AND revoked_at IS NULL", ownerId, id);

export const revokeToken = (db: D1Database, id: string, at: string) => run(db, "UPDATE api_tokens SET revoked_at = ? WHERE id = ?", at, id);
