// What the team endpoints (/api/users) send and receive: the people in the workspace, invite
// links and the request bodies. Pure types, shared by the Worker and the web.
import type { UserKind, UserRole } from "./auth";

/** One person as the team page lists them. Flags are 0 or 1, as stored. */
export interface TeamUserView {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  kind: UserKind;
  is_active: number;
  has_password: number;
  created_at: string;
  /** The person's profile photo, or null to show their initials. */
  avatarUrl: string | null;
  /** Whether this person may use Claude (access tokens, the MCP server): always for the team; for a creator, once an admin turned it on. */
  claudeAccess: boolean;
}

/** PUT /api/users/:id/claude-access: turns Claude on or off for a creator. */
export interface ClaudeAccessInput {
  on: boolean;
}

/** GET /api/users, oldest first. */
export interface TeamListView {
  users: TeamUserView[];
}

/** POST /api/users: the new person and the link that lets them choose a password. */
export interface NewUserView {
  id: string;
  inviteUrl: string;
}

/** POST /api/users/:id/invite: a fresh invite (no password yet) or reset link. */
export interface InviteLinkView {
  inviteUrl: string;
}

/** POST /api/users. Any role other than "admin" makes a member. */
export interface NewUserInput {
  name: string;
  email: string;
  role?: UserRole;
}

/** POST /api/creators: a creator with the password the admin chose (at least 10 characters). */
export interface NewCreatorInput {
  name: string;
  email: string;
  password: string;
}

/** POST /api/creators: the new creator. They sign in on the usual page with that email and password. */
export interface NewCreatorView {
  id: string;
}

/** POST /api/users/:id/password: an admin sets a creator's new password. Their sessions end. */
export interface UserPasswordInput {
  password: string;
}

/** PATCH /api/users/:id. Fields left out keep their value. */
export interface UserUpdateInput {
  name?: string;
  role?: UserRole;
  isActive?: boolean;
}

/** POST /api/users/:id/avatar (the picture's bytes as the body) and DELETE /api/users/:id/avatar: the photo now shown. */
export interface AvatarView {
  ok: true;
  avatarUrl: string | null;
}
