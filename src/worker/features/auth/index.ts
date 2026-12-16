// What other features and the app may use from auth. Import from here, never from a file inside the folder.
export { currentUser, requireAdmin, requireAdminOrCreator, requireUser, sameOrigin } from "./auth.middleware";
export { createInvite, endSessions } from "./auth.service";
export { serveAvatarFile } from "./avatars.files";
export { avatarUrl } from "./avatars.rules";
export { type AvatarEditor, getAvatarKey, removeAvatar, setAvatar } from "./avatars.service";
export {
  type UserRow,
  type UserStateRow,
  countActiveAdmins,
  createCreator,
  createUser,
  findActiveUser,
  findUser,
  findUserCredentials,
  isEmailTaken,
  listActiveUsers,
  listUsers,
  setClaudeAccess,
  setUserPassword,
  updateUser,
} from "./users.service";
