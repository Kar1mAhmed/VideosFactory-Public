// The rules of accounts and sessions: first-run setup, signing in with the login throttle,
// password hashing and changes, sessions, one-time invite links and the theme setting. The
// cookie and the middleware that gate the API are in auth.middleware.ts.
import { THEMES, type Theme } from "../../../../shared/contracts/auth";
import { fromBase64Url, randomToken, sha256Hex, toBase64Url } from "../../platform/crypto";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { email } from "../../platform/validate";
import {
  type LoginAttemptRow,
  type OpenInviteRow,
  type SessionUserRow,
  deleteLoginAttempts,
  deleteSession,
  deleteUserSessions,
  findLoginAttempts,
  findOpenInvite,
  findSessionUser,
  insertSession,
  replaceInvite,
  saveLoginAttempts,
  useInvite,
} from "./sessions.repo";
import { countUsers, findLoginByEmail, findPasswordHash, insertAdmin, updatePasswordHash, updateUserTheme } from "./users.repo";

export type { OpenInviteRow, SessionUserRow } from "./sessions.repo";

export const SESSION_DAYS = 30;
const INVITE_DAYS = 7;
// The Workers runtime caps PBKDF2 at 100,000 iterations.
const PBKDF2_ITERATIONS = 100_000;
const MIN_PASSWORD = 10;

// ---- passwords ----

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, iter, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2-sha256" || !iter || !salt || !hash) return false;
  const expected = fromBase64Url(hash);
  const actual = await pbkdf2(password, fromBase64Url(salt), Number(iter));
  if (expected.length !== actual.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected[i] ^ actual[i];
  return diff === 0;
}

/** A new password as given, or a 400 when it is too short, too long or not text. */
export function checkPassword(password: unknown): string {
  if (typeof password !== "string" || password.length < MIN_PASSWORD) {
    throw fail(400, `Use a password of at least ${MIN_PASSWORD} characters.`);
  }
  if (password.length > 200) throw fail(400, "That password is too long.");
  return password;
}

// ---- first run ----

/** Whether the setup page should show: nobody is signed in and the dashboard has no users. */
export const needsSetup = async (env: Env, signedIn: boolean): Promise<boolean> => !signedIn && (await countUsers(env.DB)) === 0;

/** Setup works only while there are no users. Checked before the body is read. */
export async function assertSetupOpen(env: Env): Promise<void> {
  if ((await countUsers(env.DB)) > 0) throw fail(409, "Setup is already done. Sign in instead.");
}

/** The person holding the setup code creates the admin account. Returns the new user's id. */
export async function setupAdmin(env: Env, input: { code: string; name: string; email: unknown; password: unknown }): Promise<string> {
  const code = env.SETUP_CODE;
  if (!code) throw fail(503, "No setup code is configured on the server.");
  if (input.code !== code) throw fail(403, "That setup code is not right.");
  if (!input.name) throw fail(400, "Enter your name.");
  const id = newId("usr");
  const address = email(input.email);
  const passwordHash = await hashPassword(checkPassword(input.password));
  await insertAdmin(env.DB, { id, email: address, name: input.name, passwordHash, at: now() });
  return id;
}

// ---- signing in ----

/** Checks the password of an active user, under the throttle. Returns the user's id. */
export async function signIn(env: Env, address: string, password: string): Promise<string> {
  await assertNotLocked(env, address);
  const row = await findLoginByEmail(env.DB, address);
  const ok = (await verifyPassword(password, row?.password_hash ?? null)) && row?.is_active === 1;
  if (!ok || !row) {
    await recordFailure(env, address);
    throw fail(401, "Wrong email or password.");
  }
  await deleteLoginAttempts(env.DB, address);
  return row.id;
}

/** A new session for the user; returns the secret the cookie carries. */
export async function createSession(env: Env, userId: string): Promise<string> {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000).toISOString();
  await insertSession(env.DB, { id: await sha256Hex(token), userId, expiresAt, at: now() });
  return token;
}

export async function endSession(env: Env, token: string): Promise<void> {
  await deleteSession(env.DB, await sha256Hex(token));
}

/** The active user behind a session secret, or null when it is unknown or expired. */
export async function userForSession(env: Env, token: string): Promise<SessionUserRow | null> {
  return findSessionUser(env.DB, await sha256Hex(token), now());
}

export async function changePassword(env: Env, userId: string, current: string, next: unknown): Promise<void> {
  const row = await findPasswordHash(env.DB, userId);
  if (!(await verifyPassword(current, row?.password_hash ?? null))) throw fail(400, "Your current password is not right.");
  await updatePasswordHash(env.DB, userId, await hashPassword(checkPassword(next)), now());
}

// ---- theme ----

/** One of THEMES, or a 400 naming them. */
export function parseTheme(v: unknown): Theme {
  const theme = THEMES.find((t) => t === v);
  if (!theme) throw fail(400, "Pick a theme: light, dark or system.");
  return theme;
}

/** Saves the colour theme the signed-in person chose. */
export async function setTheme(env: Env, userId: string, value: unknown): Promise<Theme> {
  const theme = parseTheme(value);
  await updateUserTheme(env.DB, userId, theme, now());
  return theme;
}

// ---- one-time links ----

/** A link for a person to set (invite) or reset their password. Replaces any unused one; returns the secret. */
export async function createInvite(env: Env, invite: { userId: string; purpose: "invite" | "reset" }, actor: Actor): Promise<string> {
  const { userId, purpose } = invite;
  const createdBy = actor.id;
  const token = randomToken(24);
  await replaceInvite(env.DB, {
    id: await sha256Hex(token),
    userId,
    purpose,
    expiresAt: new Date(Date.now() + INVITE_DAYS * 86400_000).toISOString(),
    createdBy,
    at: now(),
  });
  return token;
}

export async function findInvite(env: Env, token: string): Promise<OpenInviteRow> {
  const row = await findOpenInvite(env.DB, await sha256Hex(token), now());
  if (!row) throw fail(404, "This link has expired or was already used. Ask an admin for a new one.");
  return row;
}

/** Sets the password through the link, uses it up and signs the person out everywhere else. */
export async function acceptInvite(env: Env, invite: OpenInviteRow, password: unknown): Promise<void> {
  const passwordHash = await hashPassword(checkPassword(password));
  await useInvite(env.DB, { userId: invite.user_id, inviteId: invite.id, passwordHash, at: now() });
}

// ---- login throttle: 8 wrong passwords per address in 15 minutes ----

const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60_000;

/** Whether the address has used up its tries in the current window. */
export const isLocked = (row: LoginAttemptRow | null, nowMs: number): boolean =>
  Boolean(row && row.failures >= MAX_FAILURES && nowMs - Date.parse(row.window_start) < WINDOW_MS);

/** The counter after one more wrong password: a new window once the old one has passed. */
export function nextAttempts(row: LoginAttemptRow | null, nowIso: string): LoginAttemptRow {
  const fresh = !row || Date.parse(nowIso) - Date.parse(row.window_start) >= WINDOW_MS;
  return fresh ? { failures: 1, window_start: nowIso } : { failures: row.failures + 1, window_start: row.window_start };
}

async function assertNotLocked(env: Env, address: string): Promise<void> {
  if (isLocked(await findLoginAttempts(env.DB, address), Date.now())) throw fail(429, "Too many wrong passwords. Try again in 15 minutes.");
}

async function recordFailure(env: Env, address: string): Promise<void> {
  const next = nextAttempts(await findLoginAttempts(env.DB, address), now());
  await saveLoginAttempts(env.DB, address, next.failures, next.window_start);
}

/** Signs a person out everywhere (when they are deactivated). */
export async function endSessions(env: Env, userId: string): Promise<void> {
  await deleteUserSessions(env.DB, userId);
}
