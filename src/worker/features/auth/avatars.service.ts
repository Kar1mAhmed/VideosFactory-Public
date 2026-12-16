// Profile photos: a person sets, replaces or removes their own; an admin can do it for anyone.
// The key is saved on the user row (users.repo.ts) and the picture is in R2 (avatars.files.ts).
import type { UserRole } from "../../../../shared/contracts/auth";
import type { Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { now } from "../../platform/time";
import { deleteAvatarFile, putAvatarFile } from "./avatars.files";
import { checkAvatar, mayChangeAvatar } from "./avatars.rules";
import { findAvatarKey, updateAvatarKey } from "./users.repo";

/** Who asks for the change: the signed-in person's id and role. */
export type AvatarEditor = { id: string; role: UserRole };

async function existingKey(env: Env, userId: string): Promise<string | null> {
  const key = await findAvatarKey(env.DB, userId);
  if (key === undefined) throw fail(404, "That person does not exist.");
  return key;
}

function assertMayChange(by: AvatarEditor, userId: string): void {
  if (!mayChangeAvatar(by, userId)) throw fail(403, "You can change only your own photo. Ask an admin to change someone else's.");
}

/** Sets or replaces a person's photo and returns the new key. The replaced picture is deleted. */
export async function setAvatar(env: Env, input: { userId: string; bytes: ArrayBuffer; contentType: string }, by: AvatarEditor): Promise<string> {
  assertMayChange(by, input.userId);
  const file = checkAvatar(input.contentType, input.bytes.byteLength);
  const old = await existingKey(env, input.userId);
  const key = await putAvatarFile(env, input.userId, input.bytes, file);
  await updateAvatarKey(env.DB, input.userId, key, now());
  if (old && old !== key) await deleteAvatarFile(env, old);
  return key;
}

/** Removes a person's photo, so their initials show again. Removing when there is none is fine. */
export async function removeAvatar(env: Env, userId: string, by: AvatarEditor): Promise<void> {
  assertMayChange(by, userId);
  const old = await existingKey(env, userId);
  if (!old) return;
  await updateAvatarKey(env.DB, userId, null, now());
  await deleteAvatarFile(env, old);
}

/** The stored key of a person's photo (serve it with serveAvatarFile); a 404 when they have none. */
export async function getAvatarKey(env: Env, userId: string): Promise<string> {
  const key = await existingKey(env, userId);
  if (!key) throw fail(404, "This person has no photo.");
  return key;
}
