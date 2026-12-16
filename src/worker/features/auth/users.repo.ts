// SQL of the users table, which auth owns: the accounts people sign in with, their password
// hashes, role, active flag, theme and profile photo. Team changes people only through auth's services.
import type { Theme, UserKind, UserRole } from "../../../../shared/contracts/auth";
import { all, first, run } from "../../platform/db";

/** One person as the team page and Claude list them. */
export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  kind: UserKind;
  is_active: number;
  has_password: number;
  created_at: string;
  avatar_key: string | null;
  claude_access: number;
}

/** What a change of role or active flag is decided on. */
export interface UserStateRow {
  id: string;
  name: string;
  role: UserRole;
  kind: UserKind;
  is_active: number;
}

interface LoginRow {
  id: string;
  password_hash: string | null;
  is_active: number;
}

export const countUsers = async (db: D1Database): Promise<number> => (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users"))?.n ?? 0;

export const listUserRows = (db: D1Database) =>
  all<UserRow>(
    db,
    "SELECT id, email, name, role, kind, is_active, CASE WHEN password_hash IS NULL THEN 0 ELSE 1 END AS has_password, created_at, avatar_key, claude_access FROM users ORDER BY created_at ASC",
  );

export const emailTaken = async (db: D1Database, email: string): Promise<boolean> => Boolean(await first(db, "SELECT 1 FROM users WHERE email = ?", email));

export const insertAdmin = (db: D1Database, u: { id: string; email: string; name: string; passwordHash: string; at: string }) =>
  run(
    db,
    "INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) VALUES (?, ?, ?, ?, 'admin', ?, ?)",
    u.id,
    u.email,
    u.name,
    u.passwordHash,
    u.at,
    u.at,
  );

/** A person added by an admin, without a password until they use their invite link. */
export const insertMember = (db: D1Database, u: { id: string; email: string; name: string; role: UserRole; at: string }) =>
  run(db, "INSERT INTO users (id, email, name, role, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)", u.id, u.email, u.name, u.role, u.at, u.at);

/** A creator: a member who sees only their own work, with the password an admin chose for them. */
export const insertCreator = (db: D1Database, u: { id: string; email: string; name: string; passwordHash: string; at: string }) =>
  run(
    db,
    "INSERT INTO users (id, email, name, password_hash, role, kind, created_at, updated_at) VALUES (?, ?, ?, ?, 'member', 'creator', ?, ?)",
    u.id,
    u.email,
    u.name,
    u.passwordHash,
    u.at,
    u.at,
  );

/** Turns Claude on (1) or off (0) for a person; only creators read it. */
export const updateClaudeAccess = (db: D1Database, id: string, on: boolean, at: string) =>
  run(db, "UPDATE users SET claude_access = ?, updated_at = ? WHERE id = ?", on ? 1 : 0, at, id);

export const findLoginByEmail = (db: D1Database, email: string) => first<LoginRow>(db, "SELECT id, password_hash, is_active FROM users WHERE email = ?", email);

export const findPasswordHash = (db: D1Database, userId: string) =>
  first<{ password_hash: string | null }>(db, "SELECT password_hash FROM users WHERE id = ?", userId);

export const findUserPassword = (db: D1Database, id: string) =>
  first<{ id: string; password_hash: string | null }>(db, "SELECT id, password_hash FROM users WHERE id = ?", id);

export const findUserState = (db: D1Database, id: string) => first<UserStateRow>(db, "SELECT id, name, role, kind, is_active FROM users WHERE id = ?", id);

export const countActiveAdmins = async (db: D1Database): Promise<number> =>
  (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND is_active = 1"))?.n ?? 0;

/** An active person by id. */
export const findActiveUserRow = (db: D1Database, id: string) => first<{ id: string }>(db, "SELECT id FROM users WHERE id = ? AND is_active = 1", id);

export const listActiveUserRows = (db: D1Database) => all<{ id: string; name: string }>(db, "SELECT id, name FROM users WHERE is_active = 1");

export const updatePasswordHash = (db: D1Database, userId: string, hash: string, at: string) =>
  run(db, "UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?", hash, at, userId);

export const updateUserTheme = (db: D1Database, userId: string, theme: Theme, at: string) =>
  run(db, "UPDATE users SET theme = ?, updated_at = ? WHERE id = ?", theme, at, userId);

/** A person's profile photo key (null when they have none); undefined when there is no such person. */
export const findAvatarKey = async (db: D1Database, userId: string): Promise<string | null | undefined> => {
  const row = await first<{ avatar_key: string | null }>(db, "SELECT avatar_key FROM users WHERE id = ?", userId);
  return row ? row.avatar_key : undefined;
};

/** Sets (or, with null, clears) a person's profile photo key. */
export const updateAvatarKey = (db: D1Database, userId: string, key: string | null, at: string) =>
  run(db, "UPDATE users SET avatar_key = ?, updated_at = ? WHERE id = ?", key, at, userId);

/** Saves name, role and active flag. A deactivated person's sessions are ended separately (endSessions). */
export const updateUserRow = (db: D1Database, u: { id: string; name: string; role: UserRole; isActive: number; at: string }) =>
  run(db, "UPDATE users SET name = ?, role = ?, is_active = ?, updated_at = ? WHERE id = ?", u.name, u.role, u.isActive, u.at, u.id);
