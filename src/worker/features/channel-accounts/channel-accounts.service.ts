// Channel accounts: which email, username, phone number and password each channel is signed up
// with, for the whole team or one project. Admins add, change and remove them; every signed-in
// person may read the list, which never holds a password. A password is sealed with TOKEN_KEY
// (platform/token-cipher.ts) before it is stored, opened only by revealPassword (admins), and every
// reveal, set, change and removal writes a row to the password log. Nothing here is offered to
// Claude: there is no MCP tool, and the activity feed (which Claude reads) names only the channel.
import { PASSWORD_AUDIT_LIMIT } from "../../../../shared/contracts/channel-accounts";
import type { UserRole } from "../../../../shared/contracts/auth";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { openSecret, sealSecret } from "../../platform/token-cipher";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { findProjectName } from "../projects";
import { type SocialAccountRow, getSocialAccountRow, socialAccountsOverview } from "../publishing";
import {
  type ChannelAccountFields,
  type ChannelAccountRow,
  type PasswordAuditRow,
  archiveChannelAccountRow,
  findChannelAccountRow,
  findSealedPassword,
  insertChannelAccount,
  insertPasswordAudit,
  listChannelAccountRows,
  listPasswordAuditRows,
  updateChannelAccountRow,
  updateSealedPassword,
} from "./channel-accounts.repo";
import {
  accountChannel,
  accountEmail,
  accountNotes,
  accountPassword,
  accountPhone,
  accountPlatform,
  accountUsername,
  assertNamesSomething,
  activityName,
  passwordAuditAction,
} from "./channel-accounts.rules";

export type { ChannelAccountRow, PasswordAuditRow } from "./channel-accounts.repo";

/** The associated data the passwords are sealed with: a sealed password opens as nothing else. */
const PURPOSE = "channel-password";

/** Who may act on the accounts: a signed-in person. Only admins change them or see a password. */
export interface AccountsEditor {
  id: string;
  name: string;
  role: UserRole;
}

function assertAdmin(by: AccountsEditor): void {
  if (by.role !== "admin") throw fail(403, "Only an admin can change channel accounts or see their passwords.");
}

const actorOf = (by: AccountsEditor): Actor => ({ kind: "user", id: by.id, name: by.name });

/** The project's id, or null for none; a 404 when there is no such project. */
async function projectIdOf(env: Env, ref: unknown): Promise<string | null> {
  const id = text(ref, 60);
  if (!id) return null;
  const project = await findProjectName(env, id);
  if (!project) throw fail(404, "No such project. It may have been removed; reload the page.");
  return project.id;
}

async function socialAccountOf(env: Env, ref: unknown): Promise<SocialAccountRow | null> {
  const id = text(ref, 60);
  if (!id) return null;
  return getSocialAccountRow(env, id);
}

/** Every account (or one project's), and the connected social accounts they can be linked to. */
export async function listChannelAccounts(
  env: Env,
  projectRef: unknown,
): Promise<{ projectId: string | null; rows: ChannelAccountRow[]; channels: SocialAccountRow[] }> {
  const projectId = await projectIdOf(env, projectRef);
  const [rows, overview] = await Promise.all([listChannelAccountRows(env.DB, projectId), socialAccountsOverview(env, projectId ?? undefined)]);
  return { projectId, rows, channels: overview.accounts.filter((a) => a.status !== "revoked") };
}

async function mustFind(env: Env, idInput: unknown): Promise<ChannelAccountRow> {
  const id = text(idInput, 60);
  const row = id ? await findChannelAccountRow(env.DB, id) : null;
  if (!row) throw fail(404, "No such account. It may have been removed; reload the page.");
  return row;
}

const audit = (env: Env, accountId: string, by: AccountsEditor, action: Parameters<typeof insertPasswordAudit>[1]["action"], at: string) =>
  insertPasswordAudit(env.DB, { id: newId("cpa"), accountId, userId: by.id, action, at });

/** A linked social account sets the project when none is given, and must agree with one that is. */
async function linkedFields(env: Env, projectRef: unknown, socialRef: unknown): Promise<{ projectId: string | null; socialAccountId: string | null }> {
  const social = await socialAccountOf(env, socialRef);
  const projectId = projectRef === undefined && social ? social.project_id : await projectIdOf(env, projectRef);
  if (social && projectId && social.project_id !== projectId) throw fail(400, "That connected account belongs to another project; pick one of this project's.");
  return { projectId: projectId ?? social?.project_id ?? null, socialAccountId: social?.id ?? null };
}

export async function addChannelAccount(
  env: Env,
  input: {
    platform?: unknown;
    channel?: unknown;
    email?: unknown;
    username?: unknown;
    phone?: unknown;
    notes?: unknown;
    password?: unknown;
    projectId?: unknown;
    socialAccountId?: unknown;
  },
  by: AccountsEditor,
): Promise<ChannelAccountRow> {
  assertAdmin(by);
  const fields: ChannelAccountFields = {
    platform: accountPlatform(input.platform),
    channel: accountChannel(input.channel),
    email: accountEmail(input.email),
    username: accountUsername(input.username),
    phone: accountPhone(input.phone),
    notes: accountNotes(input.notes),
    ...(await linkedFields(env, input.projectId ?? undefined, input.socialAccountId)),
  };
  assertNamesSomething(fields);
  const password = accountPassword(input.password);
  const passwordEnc = password === null ? null : await sealSecret(env.TOKEN_KEY, password, PURPOSE);
  const id = newId("cha");
  const at = now();
  await insertChannelAccount(env.DB, { ...fields, id, passwordEnc, createdBy: by.id, at });
  if (passwordEnc) await audit(env, id, by, "set", at);
  await logActivity(env, actorOf(by), {
    action: "channel_account_added",
    entityType: "channel_account",
    entityId: id,
    projectId: fields.projectId,
    summary: `Added the ${activityName(fields)} to Accounts`,
  });
  const row = await findChannelAccountRow(env.DB, id);
  if (!row) throw fail(500, "The account was not saved; try again.");
  return row;
}

/** Changes only the fields that are sent. `password`: a string saves it, null or "" removes it. */
export async function updateChannelAccount(
  env: Env,
  idInput: unknown,
  input: {
    platform?: unknown;
    channel?: unknown;
    email?: unknown;
    username?: unknown;
    phone?: unknown;
    notes?: unknown;
    password?: unknown;
    projectId?: unknown;
    socialAccountId?: unknown;
  },
  by: AccountsEditor,
): Promise<ChannelAccountRow> {
  assertAdmin(by);
  const row = await mustFind(env, idInput);
  const linked =
    input.projectId === undefined && input.socialAccountId === undefined
      ? { projectId: row.project_id, socialAccountId: row.social_account_id }
      : await linkedFields(
          env,
          input.projectId === undefined ? (input.socialAccountId ? undefined : row.project_id) : input.projectId,
          input.socialAccountId === undefined ? row.social_account_id : input.socialAccountId,
        );
  const fields: ChannelAccountFields = {
    platform: input.platform === undefined ? row.platform : accountPlatform(input.platform),
    channel: input.channel === undefined ? row.channel : accountChannel(input.channel),
    email: input.email === undefined ? row.email : accountEmail(input.email),
    username: input.username === undefined ? row.username : accountUsername(input.username),
    phone: input.phone === undefined ? row.phone : accountPhone(input.phone),
    notes: input.notes === undefined ? row.notes : accountNotes(input.notes),
    ...linked,
  };
  assertNamesSomething(fields);
  const at = now();
  const password = input.password === undefined ? undefined : accountPassword(input.password);
  const action = password === undefined ? null : passwordAuditAction(row.has_password === 1, password);
  const passwordEnc = password ? await sealSecret(env.TOKEN_KEY, password, PURPOSE) : null;
  await updateChannelAccountRow(env.DB, { ...fields, id: row.id, at });
  if (action) {
    await updateSealedPassword(env.DB, row.id, passwordEnc, at);
    await audit(env, row.id, by, action, at);
  }
  await logActivity(env, actorOf(by), {
    action: "channel_account_changed",
    entityType: "channel_account",
    entityId: row.id,
    projectId: fields.projectId,
    summary: `Changed the ${activityName(fields)} in Accounts`,
  });
  return (await findChannelAccountRow(env.DB, row.id)) ?? row;
}

/** Removes an account from the lists, and its saved password with it. */
export async function removeChannelAccount(env: Env, idInput: unknown, by: AccountsEditor): Promise<void> {
  assertAdmin(by);
  const row = await mustFind(env, idInput);
  const at = now();
  await archiveChannelAccountRow(env.DB, row.id, at);
  if (row.has_password) await audit(env, row.id, by, "removed", at);
  await logActivity(env, actorOf(by), {
    action: "channel_account_removed",
    entityType: "channel_account",
    entityId: row.id,
    projectId: row.project_id,
    summary: `Removed the ${activityName(row)} from Accounts`,
  });
}

/** One account's password in plain text, for an admin; the reveal is logged. */
export async function revealPassword(env: Env, idInput: unknown, by: AccountsEditor): Promise<string> {
  assertAdmin(by);
  const row = await mustFind(env, idInput);
  const sealed = await findSealedPassword(env.DB, row.id);
  if (!sealed) throw fail(404, "No password is saved for this account.");
  const password = await openSecret(env.TOKEN_KEY, sealed, PURPOSE);
  await audit(env, row.id, by, "revealed", now());
  return password;
}

/** The newest password log entries (admins), of one project's accounts when one is given. */
export async function listPasswordAudit(env: Env, projectRef: unknown, by: AccountsEditor): Promise<PasswordAuditRow[]> {
  assertAdmin(by);
  return listPasswordAuditRows(env.DB, await projectIdOf(env, projectRef), PASSWORD_AUDIT_LIMIT);
}
