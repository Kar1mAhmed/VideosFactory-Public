// Pure rules of profile photos: who may change one, which pictures are taken, and the link that
// shows a stored photo. The bytes live in R2 (avatars.files.ts); the key is on the user row.
import { AVATAR_MAX_BYTES, type AVATAR_TYPES, type UserRole } from "../../../../shared/contracts/auth";
import { fail } from "../../platform/errors";

const EXTENSIONS: Record<(typeof AVATAR_TYPES)[number], string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };

/** Everyone may change their own photo; an admin may change anyone's. */
export const mayChangeAvatar = (by: { id: string; role: UserRole }, userId: string): boolean => by.id === userId || by.role === "admin";

/** The stored type and file extension of an uploaded photo, or a 4xx that says what to upload instead. SVG is refused: a photo is a picture, never a page. */
export function checkAvatar(contentType: string, byteLength: number): { contentType: string; ext: string } {
  const raw = contentType.split(";")[0].trim().toLowerCase();
  const type = raw === "image/jpg" ? "image/jpeg" : raw;
  const ext = EXTENSIONS[type as keyof typeof EXTENSIONS];
  if (!ext) throw fail(415, "Upload a JPG, PNG, WebP or GIF picture.");
  if (!byteLength) throw fail(400, "That file is empty.");
  if (byteLength > AVATAR_MAX_BYTES) throw fail(413, `That picture is ${(byteLength / 1048576).toFixed(1)} MB; the limit is 2 MB. Pick a smaller one.`);
  return { contentType: type, ext };
}

/**
 * The address of a person's photo, or null when they have none. The `v` part changes with the
 * picture, so a browser that cached the old one asks again.
 */
export const avatarUrl = (userId: string, key: string | null | undefined): string | null =>
  key ? `/api/users/${encodeURIComponent(userId)}/avatar?v=${(key.split("/").pop() ?? "").slice(0, 12)}` : null;
