// The Claude connection: the instructions every session reads first and the access tokens a
// session signs in with (only a hash of a token and its first characters are stored).
import { randomToken, sha256Hex } from "../../platform/crypto";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { logActivity } from "../activity";
import {
  type AccessTokenRow,
  type LiveTokenRow,
  findLiveTokenByHash,
  findTokenCreatorRow,
  findTokenOwnerRow,
  findUserRow,
  insertToken,
  listLiveTokens,
  revokeToken,
  setTokenOwner,
  stampTokenUse,
} from "./settings.repo";
import { DEFAULT_CLAUDE_INSTRUCTIONS_KEY, claudeInstructions, putSetting } from "./settings.service";

export type { AccessTokenRow } from "./settings.repo";

/** What the Claude page shows: the instructions in force, the starter text (`defaultInstructions`) and the live tokens.
 * For a creator (`creatorId`), only the tokens that work for them. */
export async function claudeConnection(
  env: Env,
  defaultInstructions: string,
  creatorId?: string,
): Promise<{ instructions: string; defaultInstructions: string; tokens: AccessTokenRow[] }> {
  const tokens = await listLiveTokens(env.DB, creatorId);
  return { instructions: await claudeInstructions(env, defaultInstructions), defaultInstructions, tokens };
}

/** Saves the instructions every session reads first (at most 40,000 characters). */
export async function saveClaudeInstructions(env: Env, instructions: unknown, actor: Actor): Promise<void> {
  if (typeof instructions !== "string" || !instructions.trim()) throw fail(400, "The instructions cannot be empty.");
  await putSetting(env, DEFAULT_CLAUDE_INSTRUCTIONS_KEY, instructions.slice(0, 40000), actor.id);
  await logActivity(env, actor, { action: "saved", entityType: "settings", summary: "Edited the instructions Claude reads" });
}

/** A new access token. Only its hash and first characters are stored; the token is returned this once.
 * A creator's token works for them: what Claude makes with it is theirs, and it reaches only their work. */
export async function createAccessToken(env: Env, name: string, actor: Actor): Promise<{ id: string; token: string }> {
  if (!name) throw fail(400, "Name the token so you can tell it apart later.");
  const token = `vf_${randomToken(30)}`;
  const id = newId("tok");
  await insertToken(env.DB, {
    id,
    name,
    tokenHash: await sha256Hex(token),
    prefix: token.slice(0, 9),
    createdBy: actor.id,
    ownerId: actor.creatorId ?? null,
    at: now(),
  });
  await logActivity(env, actor, { action: "created", entityType: "token", entityId: id, summary: `Created access token ${name}` });
  return { id, token };
}

/** Revokes a token; it stops working on the next request. */
/** Names the person a token works for: what it makes shows their name. null clears it. */
export async function setAccessTokenOwner(env: Env, id: string, ownerId: string | null): Promise<void> {
  if (ownerId && !(await findUserRow(env.DB, ownerId))) throw fail(400, "That person is not on the team.");
  await setTokenOwner(env.DB, id, ownerId);
}

export async function revokeAccessToken(env: Env, id: string): Promise<void> {
  await revokeToken(env.DB, id, now());
}

/** The live token a session sent, by its secret, or null when it is unknown or revoked. A token
 * that works for a creator stops working while they are deactivated or Claude is off for them. */
export async function findAccessToken(env: Env, token: string): Promise<LiveTokenRow | null> {
  const row = await findLiveTokenByHash(env.DB, await sha256Hex(token));
  if (row?.owner_kind === "creator" && (row.owner_active !== 1 || row.owner_claude_access !== 1)) return null;
  return row;
}

/** The person a token works for, or null (no owner, or no such token). */
export const findTokenOwner = async (env: Env, id: string): Promise<string | null> => (await findTokenOwnerRow(env.DB, id))?.owner_id ?? null;

/** The id of the person who made a token (revoked ones too), or null when it is unknown. */
export async function findTokenCreator(env: Env, id: string): Promise<string | null> {
  return (await findTokenCreatorRow(env.DB, id))?.created_by ?? null;
}

/** Records that a token was just used (shown on the Claude page). */
export async function touchAccessToken(env: Env, id: string): Promise<void> {
  await stampTokenUse(env.DB, id, now());
}
