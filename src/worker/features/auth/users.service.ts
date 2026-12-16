// The people in the workspace as identities: listing them, adding one without a password,
// reading what a change is decided on and saving it. The team rules (the invite flow, the last
// admin) are in features/team, which builds on these.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { Env } from "../../platform/env";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { checkPassword, hashPassword } from "./auth.service";
import {
  type UserRow,
  type UserStateRow,
  countActiveAdmins as countActiveAdminRows,
  emailTaken,
  findActiveUserRow,
  findUserPassword,
  findUserState,
  insertCreator,
  insertMember,
  listActiveUserRows,
  listUserRows,
  updateClaudeAccess,
  updatePasswordHash,
  updateUserRow,
} from "./users.repo";

export type { UserRow, UserStateRow } from "./users.repo";

/** Everyone, oldest first. */
export const listUsers = (env: Env): Promise<UserRow[]> => listUserRows(env.DB);

export const isEmailTaken = (env: Env, address: string): Promise<boolean> => emailTaken(env.DB, address);

/** Adds a person without a password (they choose one through an invite link). Returns the new id. */
export async function createUser(env: Env, input: { email: string; name: string; role: UserRole }): Promise<string> {
  const id = newId("usr");
  await insertMember(env.DB, { id, email: input.email, name: input.name, role: input.role, at: now() });
  return id;
}

/** Adds a creator with the password an admin chose (at least 10 characters). Returns the new id. */
export async function createCreator(env: Env, input: { email: string; name: string; password: unknown }): Promise<string> {
  const passwordHash = await hashPassword(checkPassword(input.password));
  const id = newId("usr");
  await insertCreator(env.DB, { id, email: input.email, name: input.name, passwordHash, at: now() });
  return id;
}

/** Sets a new password for a person, as an admin does for a creator. Sessions are not ended here: call endSessions. */
export async function setUserPassword(env: Env, userId: string, password: unknown): Promise<void> {
  await updatePasswordHash(env.DB, userId, await hashPassword(checkPassword(password)), now());
}

/** Turns Claude on or off for a person (only a creator's flag is read). */
export async function setClaudeAccess(env: Env, userId: string, on: boolean): Promise<void> {
  await updateClaudeAccess(env.DB, userId, on, now());
}

/** A person's id and password hash (null until they set one), or null when there is no such person. */
export const findUserCredentials = (env: Env, id: string): Promise<{ id: string; password_hash: string | null } | null> => findUserPassword(env.DB, id);

/** A person's name, role and active flag, or null when there is no such person. */
export const findUser = (env: Env, id: string): Promise<UserStateRow | null> => findUserState(env.DB, id);

export const countActiveAdmins = (env: Env): Promise<number> => countActiveAdminRows(env.DB);

/** Saves name, role and active flag. Deactivating does not end sessions: call endSessions. */
export async function updateUser(env: Env, u: { id: string; name: string; role: UserRole; isActive: number }): Promise<void> {
  await updateUserRow(env.DB, { ...u, at: now() });
}

/** An active person's id, or null when the person is unknown or no longer active. */
export const findActiveUser = (env: Env, id: string): Promise<{ id: string } | null> => findActiveUserRow(env.DB, id);

/** Every active person, by id and name. */
export const listActiveUsers = (env: Env): Promise<{ id: string; name: string }[]> => listActiveUserRows(env.DB);
