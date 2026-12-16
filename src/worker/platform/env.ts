// What every request and job runs with: the Worker's bindings and secrets (Env), the Hono
// variables of a signed-in request (AppEnv) and who is acting (Actor). Service functions take
// `env` first and `actor` last (docs/engineering/code-architecture.md, "Context").

import type { UserKind } from "../../../shared/contracts/auth";

export interface Env {
  DB: D1Database;
  ASSETS_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  SETUP_CODE?: string;
  ELEVENLABS_API_KEY?: string; // optional: lets the dashboard search ElevenLabs voices
  // Direct-to-R2 uploads for large videos (see platform/storage.ts). The two keys are secrets
  // from an R2 API token; the account id and bucket name are plain vars in wrangler.jsonc.
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_ACCOUNT_ID?: string;
  R2_BUCKET_NAME?: string;
  // The dashboard's public https address (a var in wrangler.jsonc), for links an outside service
  // fetches by itself, such as Instagram downloading a video. Read through platform/public-origin.ts.
  PUBLIC_ORIGIN?: string;
  // Google OAuth client for connecting YouTube accounts (see integrations/google.ts).
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  // Connect sign-in for the other platforms (docs/connect-platforms.md).
  META_APP_ID?: string;
  META_APP_SECRET?: string;
  META_CONFIG_ID?: string; // only for "Facebook Login for Business" apps
  INSTAGRAM_APP_ID?: string;
  INSTAGRAM_APP_SECRET?: string;
  TIKTOK_CLIENT_KEY?: string;
  TIKTOK_CLIENT_SECRET?: string;
  // The key that encrypts the stored sign-in tokens of connected accounts (platform/token-cipher.ts):
  // a long random secret. Never change or remove it once set: the stored tokens can only be read with it.
  TOKEN_KEY?: string;
}

export type ActorKind = "user" | "claude" | "system";
export interface Actor {
  kind: ActorKind;
  id: string | null;
  name: string;
  origin?: string; // where the request came in, for building links back to this site
  /** Set when the actor is a creator, or Claude working with a creator's token: the creator's user id.
   * Such an actor sees and changes only that creator's own projects, styles, videos and publications
   * (features/creators). Absent for the team, Claude with a team token and the system. */
  creatorId?: string;
}

export type { UserKind };

/** A signed-in dashboard user, as the session middleware puts it on the request. */
export interface User {
  id: string;
  email: string;
  name: string;
  role: "admin" | "member";
  kind: UserKind;
  is_active: number;
  has_password: number;
  created_at: string;
  /** 1 when an admin turned Claude on for a creator; not read for the team. */
  claude_access: number;
}

export type AppEnv = { Bindings: Env; Variables: { user: User } };

export const actorOf = (user: User): Actor =>
  user.kind === "creator" ? { kind: "user", id: user.id, name: user.name, creatorId: user.id } : { kind: "user", id: user.id, name: user.name };

/** Whether a person may use Claude (access tokens, the MCP server): the team always; a creator once an admin turned it on. */
export const hasClaudeAccess = (u: { kind: UserKind; claude_access: number }): boolean => u.kind !== "creator" || u.claude_access === 1;

/** The creator a signed-in user's lists are limited to, or undefined for the team (who see everything). */
export const creatorOf = (user: User): string | undefined => (user.kind === "creator" ? user.id : undefined);
