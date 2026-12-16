// The rules of the team: who is in the workspace, adding a person with an invite link, new
// invite or reset links, and changing a role or deactivating someone without losing the last admin.
// The users themselves are auth's: this builds on its services.
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { email } from "../../platform/validate";
import { logActivity } from "../activity";
import {
  type UserRow,
  countActiveAdmins,
  createCreator,
  createInvite,
  createUser,
  endSessions,
  findUser,
  findUserCredentials,
  isEmailTaken,
  listUsers,
  setClaudeAccess,
  setUserPassword,
  updateUser,
} from "../auth";
import { nextUserState, removesAnAdmin } from "./team.rules";

export const listTeam = (env: Env): Promise<UserRow[]> => listUsers(env);

/** Adds a person (a member unless "admin" is asked for) and returns their id and invite secret. */
export async function addMember(env: Env, input: { name: string; email: unknown; role: unknown }, actor: Actor): Promise<{ id: string; token: string }> {
  if (!input.name) throw fail(400, "Enter the person's name.");
  const address = email(input.email);
  if (await isEmailTaken(env, address)) throw fail(409, "Someone already has that email.");
  const id = await createUser(env, { email: address, name: input.name, role: input.role === "admin" ? "admin" : "member" });
  const token = await createInvite(env, { userId: id, purpose: "invite" }, actor);
  await logActivity(env, actor, { action: "created", entityType: "user", entityId: id, summary: `Added ${input.name} to the team` });
  return { id, token };
}

/** Adds a creator with the email and password the admin chose. They sign in on the usual page and
 * see only their own work. Returns the new id. */
export async function addCreator(env: Env, input: { name: string; email: unknown; password: unknown }, actor: Actor): Promise<string> {
  if (!input.name) throw fail(400, "Enter the creator's name.");
  const address = email(input.email);
  if (await isEmailTaken(env, address)) throw fail(409, "Someone already has that email.");
  const id = await createCreator(env, { email: address, name: input.name, password: input.password });
  await logActivity(env, actor, { action: "created", entityType: "user", entityId: id, summary: `Added ${input.name} as a creator` });
  return id;
}

/** An admin sets a creator's new password. Their open sessions end, so the old password stops working everywhere. */
export async function setCreatorPassword(env: Env, userId: string, password: unknown, actor: Actor): Promise<void> {
  const row = await findUser(env, userId);
  if (!row) throw fail(404, "That person does not exist.");
  if (row.kind !== "creator") throw fail(400, "Team members choose their own password: send them a reset link instead.");
  await setUserPassword(env, row.id, password);
  await endSessions(env, row.id);
  await logActivity(env, actor, { action: "updated", entityType: "user", entityId: row.id, summary: `Set a new password for ${row.name}` });
}

/** Turns Claude (their own access tokens and the MCP server) on or off for a creator. Off, their tokens stop working at once. */
export async function setCreatorClaudeAccess(env: Env, userId: string, on: unknown, actor: Actor): Promise<void> {
  if (typeof on !== "boolean") throw fail(400, "Say on: true or on: false.");
  const row = await findUser(env, userId);
  if (!row) throw fail(404, "That person does not exist.");
  if (row.kind !== "creator") throw fail(400, "The team always has Claude. This switch is for creators.");
  await setClaudeAccess(env, row.id, on);
  await logActivity(env, actor, {
    action: "updated",
    entityType: "user",
    entityId: row.id,
    summary: `${on ? "Turned on" : "Turned off"} Claude for ${row.name}`,
  });
}

/** A new link for a person: an invite while they have no password, else a password reset. Returns the secret. */
export async function newInviteLink(env: Env, userId: string, actor: Actor): Promise<string> {
  const row = await findUserCredentials(env, userId);
  if (!row) throw fail(404, "That person does not exist.");
  return createInvite(env, { userId: row.id, purpose: row.password_hash ? "reset" : "invite" }, actor);
}

/** Renames, changes the role or (de)activates a person. Deactivating ends their sessions. The last active admin stays an admin. */
export async function updateMember(env: Env, userId: string, input: { name: string; role: unknown; isActive: unknown }): Promise<void> {
  const row = await findUser(env, userId);
  if (!row) throw fail(404, "That person does not exist.");
  const next = nextUserState(row, input);
  if (row.kind === "creator" && next.role === "admin") throw fail(400, "A creator cannot be an admin. Add them to the team as a new person instead.");
  if (removesAnAdmin(row, next) && (await countActiveAdmins(env)) <= 1) throw fail(400, "This is the only admin. Make someone else an admin first.");
  await updateUser(env, { id: row.id, name: input.name || row.name, role: next.role, isActive: next.isActive });
  if (next.isActive === 0) await endSessions(env, row.id);
}
