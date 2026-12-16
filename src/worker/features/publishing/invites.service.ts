// Connect links: an admin creates a link for a project and sends it to whoever owns the
// channel (a friend, a client). They open it, sign in with Google and pick the channel;
// it is added to the project. No dashboard account is needed.
//
// The link carries a random token; only its hash is stored. A link works for any number
// of channels until it expires or is revoked, so one person can connect several channels.
import { randomToken, sha256Hex } from "../../platform/crypto";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { countInviteUse, findInviteById, findInviteByTokenHash, insertInvite, listInvitesSince, revokeInvite, type InviteRow } from "./invites.repo";

export type { InviteRow } from "./invites.repo";

const INVITE_DAYS = 7;

async function createConnectLink(env: Env, projectId: string, label: unknown, createdBy: string): Promise<{ token: string; invite: InviteRow }> {
  const token = randomToken(24);
  const id = newId("inv");
  const expires = new Date(Date.now() + INVITE_DAYS * 86400_000).toISOString();
  await insertInvite(env.DB, {
    id,
    tokenHash: await sha256Hex(token),
    projectId,
    label: text(label, 120),
    createdBy: text(createdBy, 120),
    createdAt: now(),
    expiresAt: expires,
  });
  const row = await findInviteById(env.DB, id);
  if (!row) throw new Error("The connect link was not saved.");
  return { token, invite: row };
}

/** POST /api/connect-links: a link for the project (id or slug), logged. `origin` is the
 *  dashboard's, for the full link. */
export async function createProjectConnectLink(
  env: Env,
  link: { project: string; label: unknown; origin: string },
  actor: Actor,
): Promise<{ link: InviteRow; url: string }> {
  const { project: projectRef, label, origin } = link;
  const project = await getProjectRow(env, projectRef);
  const { token, invite } = await createConnectLink(env, project.id, label, actor.name);
  await logActivity(env, actor, {
    action: "created",
    entityType: "settings",
    summary: `Created a YouTube connect link for ${project.name}${invite.label ? ` (${invite.label})` : ""}`,
  });
  // The only time the full link is returned.
  return { link: invite, url: `${origin}/connect/${token}` };
}

// Recent links, newest first: active ones and those that ended in the last 30 days.
export async function listConnectLinks(env: Env, projectId?: string): Promise<InviteRow[]> {
  const since = new Date(Date.now() - 30 * 86400_000).toISOString();
  return listInvitesSince(env.DB, since, projectId);
}

export async function revokeConnectLink(env: Env, id: string): Promise<void> {
  await revokeInvite(env.DB, id, now());
}

// The invite for a token from a link, or null when unknown. Expired/revoked ones are returned
// too, so the page can say why the link no longer works.
export async function findConnectLink(env: Env, token: string): Promise<InviteRow | null> {
  if (!token || token.length > 100) return null;
  return findInviteByTokenHash(env.DB, await sha256Hex(token));
}

export function usableConnectLink(row: InviteRow | null): InviteRow {
  if (!row) throw fail(404, "This link is not valid. Ask for a new one.");
  if (row.revoked_at) throw fail(410, "This link was cancelled. Ask for a new one.");
  if (Date.parse(row.expires_at) <= Date.now()) throw fail(410, "This link has expired. Ask for a new one.");
  return row;
}

export async function markConnectLinkUsed(env: Env, id: string): Promise<void> {
  await countInviteUse(env.DB, id, now());
}
