// SQL of auth's sessions, one-time invite links and the login throttle (the users table is in
// users.repo.ts). Session and invite ids are SHA-256 hashes of the secret the browser holds; the
// raw secret is never stored.
import type { Theme } from "../../../../shared/contracts/auth";
import { batch, first, run } from "../../platform/db";
import type { User } from "../../platform/env";

/** The signed-in user as the session middleware puts it on the request. */
export interface SessionUserRow extends User {
  theme: Theme;
  avatar_key: string | null;
}

export interface OpenInviteRow {
  id: string;
  user_id: string;
  purpose: "invite" | "reset";
  name: string;
  email: string;
}

export interface LoginAttemptRow {
  failures: number;
  window_start: string;
}

const USER_COLUMNS =
  "u.id, u.email, u.name, u.role, u.kind, u.is_active, CASE WHEN u.password_hash IS NULL THEN 0 ELSE 1 END AS has_password, u.created_at, u.theme, u.avatar_key, u.claude_access";

// ---- sessions ----

export const insertSession = (db: D1Database, s: { id: string; userId: string; expiresAt: string; at: string }) =>
  run(db, "INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)", s.id, s.userId, s.expiresAt, s.at);

export const deleteSession = (db: D1Database, id: string) => run(db, "DELETE FROM sessions WHERE id = ?", id);

export const deleteUserSessions = (db: D1Database, userId: string) => run(db, "DELETE FROM sessions WHERE user_id = ?", userId);

/** The active user behind a live session. */
export const findSessionUser = (db: D1Database, sessionId: string, at: string) =>
  first<SessionUserRow>(
    db,
    `SELECT ${USER_COLUMNS} FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ? AND u.is_active = 1`,
    sessionId,
    at,
  );

// ---- one-time links ----

/** An unused, unexpired link of an active user, with who it is for. */
export const findOpenInvite = (db: D1Database, id: string, at: string) =>
  first<OpenInviteRow>(
    db,
    "SELECT i.id, i.user_id, i.purpose, u.name, u.email FROM invites i JOIN users u ON u.id = i.user_id WHERE i.id = ? AND i.used_at IS NULL AND i.expires_at > ? AND u.is_active = 1",
    id,
    at,
  );

/** A new link for a user, replacing any unused one, in one transaction. */
export const replaceInvite = (
  db: D1Database,
  i: { id: string; userId: string; purpose: "invite" | "reset"; expiresAt: string; createdBy: string | null; at: string },
) =>
  batch(db, [
    db.prepare("DELETE FROM invites WHERE user_id = ? AND used_at IS NULL").bind(i.userId),
    db
      .prepare("INSERT INTO invites (id, user_id, purpose, expires_at, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?)")
      .bind(i.id, i.userId, i.purpose, i.expiresAt, i.createdBy, i.at),
  ]);

/** Sets the password chosen through a link, uses the link up and ends the user's other sessions, in one transaction. */
export const useInvite = (db: D1Database, u: { userId: string; inviteId: string; passwordHash: string; at: string }) =>
  batch(db, [
    db.prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").bind(u.passwordHash, u.at, u.userId),
    db.prepare("UPDATE invites SET used_at = ? WHERE id = ?").bind(u.at, u.inviteId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(u.userId),
  ]);

// ---- login throttle ----

export const findLoginAttempts = (db: D1Database, email: string) =>
  first<LoginAttemptRow>(db, "SELECT failures, window_start FROM login_attempts WHERE email = ?", email);

export const saveLoginAttempts = (db: D1Database, email: string, failures: number, windowStart: string) =>
  run(
    db,
    "INSERT INTO login_attempts (email, failures, window_start) VALUES (?, ?, ?) ON CONFLICT(email) DO UPDATE SET failures = excluded.failures, window_start = excluded.window_start",
    email,
    failures,
    windowStart,
  );

export const deleteLoginAttempts = (db: D1Database, email: string) => run(db, "DELETE FROM login_attempts WHERE email = ?", email);
