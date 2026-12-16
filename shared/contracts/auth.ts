// What the sign-in endpoints (/api/auth/*) send and receive: the signed-in user, the setup
// state, invite links and the request bodies. Pure types and constants, shared by the Worker
// and the web.
import type { OkResponse } from "./common";

export const USER_ROLES = ["admin", "member"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** What kind of account a person has. "team" sees the whole workspace; "creator" sees and makes
 * only their own projects, styles, videos and publications (docs/ARCHITECTURE.md, "Creators"). */
export const USER_KINDS = ["team", "creator"] as const;
export type UserKind = (typeof USER_KINDS)[number];

/** The picture types a profile photo may be, and the largest one accepted (2 MB). */
export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"] as const;
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

/** The dashboard's colour theme, saved on the user. "system" follows the device. */
export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

/** The signed-in user's own record (GET /api/auth/state). Flags are 0 or 1, as stored. */
export interface SessionUserView {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  kind: UserKind;
  is_active: number;
  has_password: number;
  created_at: string;
  theme: Theme;
  /** The person's profile photo (GET /api/users/:id/avatar), or null to show their initials. */
  avatarUrl: string | null;
  /** Whether this person may use Claude (access tokens, the MCP server): always for the team; for a creator, once an admin turned it on. */
  claudeAccess: boolean;
}

/** GET /api/auth/state */
export interface AuthStateView {
  /** True only when nobody is signed in and the dashboard has no users yet. */
  needsSetup: boolean;
  user: SessionUserView | null;
}

/** GET /api/auth/invite/:token: who a one-time link is for. */
export interface InviteView {
  name: string;
  email: string;
  purpose: "invite" | "reset";
}

/** The answer of the sign-in, sign-out, setup, invite and password endpoints (the shared OkResponse). */
export type OkView = OkResponse;

/** PUT /api/auth/theme */
export interface ThemeView {
  ok: true;
  theme: Theme;
}

/** POST /api/auth/setup: the first admin, with the server's setup code. */
export interface SetupInput {
  code: string;
  name: string;
  email: string;
  password: string;
}

/** POST /api/auth/login */
export interface LoginInput {
  email: string;
  password: string;
}

/** POST /api/auth/invite/:token: the password chosen through a one-time link. */
export interface InviteAcceptInput {
  password: string;
}

/** POST /api/auth/password */
export interface PasswordChangeInput {
  current: string;
  next: string;
}

/** PUT /api/auth/theme */
export interface ThemeInput {
  theme: Theme;
}
