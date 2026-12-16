// Google OAuth for YouTube accounts.
//
// Tokens pasted from OAuth Playground expire after an hour and come without a
// refresh token we can use, so posting failed once the hour was up. The
// "Connect with Google" flow here asks for offline access, which returns a
// refresh token issued to our own OAuth client; publishing then refreshes the
// access token whenever it is about to expire.
//
// Setup (once): in Google Cloud create an OAuth client of type "Web application",
// add the redirect URI  https://<dashboard host>/api/oauth/google/callback
// and set the two secrets:  wrangler secret put GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET
import type { Env } from "../platform/env";
import { fail } from "../platform/errors";

const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/youtube.upload",
  "https://www.googleapis.com/auth/youtube.readonly",
  // For Phase 4 (metrics): asked now so the account does not need a second consent later.
  "https://www.googleapis.com/auth/yt-analytics.readonly",
];

const googleRedirectUri = (origin: string) => `${origin}/api/oauth/google/callback`;

export function googleConfigured(env: Env): boolean {
  return Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
}

function requireConfig(env: Env): { id: string; secret: string } {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw fail(400, "Google sign-in is not set up. Set the GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET secrets on the Worker.");
  }
  return { id: env.GOOGLE_CLIENT_ID, secret: env.GOOGLE_CLIENT_SECRET };
}

export function googleAuthUrl(env: Env, origin: string, state: string): string {
  const { id } = requireConfig(env);
  const params = new URLSearchParams({
    client_id: id,
    redirect_uri: googleRedirectUri(origin),
    response_type: "code",
    scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline", // returns a refresh token
    prompt: "consent", // always return the refresh token, even on reconnect
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

interface GoogleTokenResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

async function tokenRequest(env: Env, params: Record<string, string>): Promise<GoogleTokenResponse & { access_token: string }> {
  const { id, secret } = requireConfig(env);
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, ...params }),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as GoogleTokenResponse;
  if (!res.ok || !data.access_token) {
    throw new Error(`Google token request failed (${res.status}): ${data.error_description || data.error || "no access token"}`);
  }
  return { ...data, access_token: data.access_token };
}

export async function exchangeGoogleCode(env: Env, code: string, origin: string) {
  const data = await tokenRequest(env, { code, grant_type: "authorization_code", redirect_uri: googleRedirectUri(origin) });
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresInSeconds: data.expires_in,
    scope: data.scope,
  };
}

export async function refreshGoogleToken(env: Env, refreshToken: string) {
  const data = await tokenRequest(env, { refresh_token: refreshToken, grant_type: "refresh_token" });
  return {
    accessToken: data.access_token,
    // Google normally keeps the same refresh token; store a new one if it sends one.
    refreshToken: data.refresh_token,
    expiresInSeconds: data.expires_in,
    scope: data.scope,
  };
}

// The channel the token belongs to, used as the account's name and id.
export async function youtubeChannel(accessToken: string): Promise<{ id: string; title: string } | null> {
  const res = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { items?: { id: string; snippet?: { title?: string } }[] };
  const ch = data.items?.[0];
  return ch ? { id: ch.id, title: ch.snippet?.title ?? ch.id } : null;
}
