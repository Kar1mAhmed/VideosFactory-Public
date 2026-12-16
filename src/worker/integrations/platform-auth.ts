// "Connect" sign-in for Facebook Pages, Instagram and TikTok (YouTube is in google.ts).
// Each provider turns an OAuth code into one or more accounts to store, and renews its
// tokens where the platform needs it. Setup per platform: docs/connect-platforms.md.
//
// - Facebook (Facebook Login): user token -> long-lived user token -> one Page token per
//   Page the person can post to. Page tokens made from a long-lived user token do not
//   expire on a timer, so no renewal. Docs: docs/platforms/facebook.md section 2.
//   The same sign-in also adds the Instagram professional account linked to each Page
//   ("Instagram API with Facebook Login"): it posts through graph.facebook.com with the
//   Page token, so it needs no Instagram app id of its own.
// - Instagram (Instagram API with Instagram Login): short-lived -> 60-day long-lived
//   token, renewed with refresh_access_token (needs the token to be 24 h old).
//   Docs: docs/platforms/instagram.md section 2.
// - TikTok (Login Kit v2): 2-hour access token + 180-day refresh token that ROTATES:
//   every refresh returns a new refresh token that must replace the old one.
//   Docs: docs/platforms/tiktok.md sections 2.5-2.7.
import type { OAuthProvider } from "../../../shared/contracts/publishing";
import type { Platform } from "../../../shared/domain/platforms";
import type { Env } from "../platform/env";
import { fail } from "../platform/errors";

const GRAPH = "https://graph.facebook.com/v21.0";
const IG_GRAPH = "https://graph.instagram.com";

interface Tokens {
  accessToken: string;
  refreshToken?: string;
  expiresInSeconds?: number;
  scope?: string;
}

interface ConnectedAccount {
  platform: Platform;
  displayName: string;
  platformAccountId: string;
  tokens: Tokens;
}

// Pages: list, read, post, read Reel insights. Instagram (via the linked Page): read the account,
// publish, read Reel insights. Every one of these must be added in the Meta app first: asking for
// a permission the app has not added makes Facebook show "Invalid Scopes" instead of the sign-in.
const FACEBOOK_SCOPES =
  "pages_show_list,pages_read_engagement,pages_manage_posts,read_insights,business_management,instagram_basic,instagram_content_publish,instagram_manage_insights";

// What is stored on each account: only the permissions the person granted, so the stats reader
// knows whether insights can be read (a person may untick one in the Facebook dialog).
const FACEBOOK_PAGE_PERMISSIONS = ["pages_show_list", "pages_read_engagement", "pages_manage_posts", "read_insights"];
const IG_VIA_FACEBOOK_PERMISSIONS = ["instagram_basic", "instagram_content_publish", "instagram_manage_insights"];

/** The stored scopes of a Facebook Page and its Instagram account, from the permissions granted.
 *  Unknown (the permissions read failed): the publishing ones, as before insights were asked for. */
export function facebookStoredScopes(granted: ReadonlySet<string> | null): { page: string; instagram: string } {
  const keep = (all: string[]) => (granted ? all.filter((p) => granted.has(p)) : all.filter((p) => !p.endsWith("insights")));
  return { page: keep(FACEBOOK_PAGE_PERMISSIONS).join(","), instagram: ["via_facebook", ...keep(IG_VIA_FACEBOOK_PERMISSIONS)].join(",") };
}

const oauthRedirectUri = (origin: string, provider: OAuthProvider) => `${origin}/api/oauth/${provider}/callback`;

// A value pasted into the Cloudflare dashboard often keeps a trailing line break, which the
// platform then rejects ("unauthorized_client"). Trim it; a blank value counts as not set.
const clean = (v?: string) => v?.trim() || undefined;

function config(env: Env, provider: OAuthProvider): { id?: string; secret?: string; names: string } {
  if (provider === "facebook") return { id: clean(env.META_APP_ID), secret: clean(env.META_APP_SECRET), names: "META_APP_ID and META_APP_SECRET" };
  if (provider === "instagram")
    return { id: clean(env.INSTAGRAM_APP_ID), secret: clean(env.INSTAGRAM_APP_SECRET), names: "INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET" };
  return { id: clean(env.TIKTOK_CLIENT_KEY), secret: clean(env.TIKTOK_CLIENT_SECRET), names: "TIKTOK_CLIENT_KEY and TIKTOK_CLIENT_SECRET" };
}

export const providerConfigured = (env: Env, provider: OAuthProvider) => {
  const c = config(env, provider);
  return Boolean(c.id && c.secret);
};

function requireConfig(env: Env, provider: OAuthProvider): { id: string; secret: string } {
  const c = config(env, provider);
  if (!c.id || !c.secret) throw fail(400, `${PROVIDER_LABEL[provider]} sign-in is not set up. Set the ${c.names} secrets on the Worker.`);
  return { id: c.id, secret: c.secret };
}

export const PROVIDER_LABEL: Record<OAuthProvider, string> = { facebook: "Facebook", instagram: "Instagram", tiktok: "TikTok" };

export function providerAuthUrl(env: Env, provider: OAuthProvider, origin: string, state: string): string {
  const { id } = requireConfig(env, provider);
  const redirect_uri = oauthRedirectUri(origin, provider);
  if (provider === "facebook") {
    const params = new URLSearchParams({
      client_id: id,
      redirect_uri,
      state,
      response_type: "code",
      // Only the three permissions publishing and Reels insights need (facebook.md section 1).
      scope: FACEBOOK_SCOPES,
    });
    // Apps using "Facebook Login for Business" pick permissions in a configuration
    // instead of a scope list: its id replaces the scope.
    if (env.META_CONFIG_ID) {
      params.delete("scope");
      params.set("config_id", env.META_CONFIG_ID);
    }
    return `https://www.facebook.com/v21.0/dialog/oauth?${params}`;
  }
  if (provider === "instagram") {
    const params = new URLSearchParams({
      client_id: id,
      redirect_uri,
      state,
      response_type: "code",
      scope: "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights",
    });
    return `https://www.instagram.com/oauth/authorize?${params}`;
  }
  const params = new URLSearchParams({
    client_key: id,
    redirect_uri,
    state,
    response_type: "code",
    scope: "user.info.basic,video.publish",
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params}`;
}

// Parse a platform response and turn its error shapes into one message.
// Meta: HTTP error + { error: { message } }. TikTok token: { error: "invalid_grant",
// error_description }. TikTok APIs: { error: { code: "ok" } } on success.
async function json<T>(res: Response, what: string): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as T & {
    error?: string | { code?: string; message?: string };
    error_description?: string;
    error_message?: string;
  };
  const err = data.error;
  const failed = !res.ok || (typeof err === "string" && err !== "") || (typeof err === "object" && err !== null && err.code !== undefined && err.code !== "ok");
  if (failed) {
    const msg = (typeof err === "object" ? err?.message || err?.code : err) || data.error_description || data.error_message || `HTTP ${res.status}`;
    throw new Error(`${what} failed (${res.status}): ${msg}`);
  }
  return data;
}

const timeout = () => AbortSignal.timeout(20_000);

// ---- code -> accounts ----

export async function connectWithCode(env: Env, provider: OAuthProvider, code: string, origin: string): Promise<ConnectedAccount[]> {
  const app = requireConfig(env, provider);
  const redirectUri = oauthRedirectUri(origin, provider);
  if (provider === "facebook") return facebookAccounts(app, redirectUri, code);
  if (provider === "instagram") return instagramAccounts(app, redirectUri, code);
  return tiktokAccounts(app, redirectUri, code);
}

interface App {
  id: string;
  secret: string;
}

// Facebook Login: user token -> long-lived user token -> one Page token per Page, and the
// Instagram account linked to each Page.
async function facebookAccounts({ id, secret }: App, redirect_uri: string, code: string): Promise<ConnectedAccount[]> {
  const short = await json<{ access_token: string }>(
    await fetch(`${GRAPH}/oauth/access_token?${new URLSearchParams({ client_id: id, client_secret: secret, redirect_uri, code })}`, { signal: timeout() }),
    "Facebook code exchange",
  );
  const long = await json<{ access_token: string }>(
    await fetch(
      `${GRAPH}/oauth/access_token?${new URLSearchParams({ grant_type: "fb_exchange_token", client_id: id, client_secret: secret, fb_exchange_token: short.access_token })}`,
      { signal: timeout() },
    ),
    "Facebook long-lived token",
  );
  const pages = await json<{
    data?: { id: string; name: string; access_token?: string; tasks?: string[]; instagram_business_account?: { id: string; username?: string } }[];
  }>(
    await fetch(
      `${GRAPH}/me/accounts?${new URLSearchParams({ fields: "id,name,access_token,tasks,instagram_business_account{id,username}", limit: "100", access_token: long.access_token })}`,
      { signal: timeout() },
    ),
    "Facebook Pages list",
  );
  // Which permissions were granted. A failure here must not stop the connection: the account is
  // then stored without insights, and reconnecting reads them again.
  const granted = await fetch(`${GRAPH}/me/permissions?${new URLSearchParams({ access_token: long.access_token })}`, { signal: timeout() })
    .then(async (r) => (r.ok ? ((await r.json()) as { data?: { permission?: string; status?: string }[] }) : null))
    .then((b) => (b?.data ? new Set(b.data.filter((d) => d.status === "granted" && d.permission).map((d) => d.permission as string)) : null))
    .catch(() => null);
  const scopes = facebookStoredScopes(granted);
  const usable = (pages.data ?? []).filter((p) => p.access_token && (p.tasks ?? ["CREATE_CONTENT"]).some((t) => t === "CREATE_CONTENT" || t === "MANAGE"));
  if (!usable.length) {
    throw new Error(
      'No Facebook Page you can post to was shared. Connect again, click "Edit access" and tick the Page; you must be able to create content on it.',
    );
  }
  const accounts: ConnectedAccount[] = [];
  for (const p of usable) {
    // No expiry: Page tokens from a long-lived user token do not expire on a timer.
    accounts.push({
      platform: "facebook",
      displayName: p.name,
      platformAccountId: p.id,
      tokens: { accessToken: p.access_token ?? "", scope: scopes.page },
    });
    const ig = p.instagram_business_account;
    if (ig?.id) {
      // Marked "via_facebook" so the adapter posts through graph.facebook.com.
      accounts.push({
        platform: "instagram",
        displayName: ig.username ? `@${ig.username}` : `Instagram of ${p.name}`,
        platformAccountId: ig.id,
        tokens: { accessToken: p.access_token ?? "", scope: scopes.instagram },
      });
    }
  }
  return accounts;
}

// Instagram Login: short-lived token -> 60-day token, and the account it belongs to.
async function instagramAccounts({ id, secret }: App, redirect_uri: string, code: string): Promise<ConnectedAccount[]> {
  const res = await fetch("https://api.instagram.com/oauth/access_token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, grant_type: "authorization_code", redirect_uri, code }),
    signal: timeout(),
  });
  // The response is either flat or wrapped in data[] depending on API version.
  const raw = await json<{ access_token?: string; permissions?: string | string[]; data?: { access_token: string; permissions?: string | string[] }[] }>(
    res,
    "Instagram code exchange",
  );
  const short = raw.data?.[0] ?? raw;
  if (!short.access_token) throw new Error("Instagram did not return an access token.");
  const granted = Array.isArray(short.permissions) ? short.permissions.join(",") : (short.permissions ?? "");
  if (granted && !granted.includes("instagram_business_content_publish")) {
    throw new Error("Publishing permission was not granted. Connect again and allow every permission Instagram shows.");
  }
  const long = await json<{ access_token: string; expires_in?: number }>(
    await fetch(
      `${IG_GRAPH}/access_token?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: secret, access_token: short.access_token })}`,
      { signal: timeout() },
    ),
    "Instagram long-lived token",
  );
  const me = await json<{ user_id?: string; id?: string; username?: string; account_type?: string }>(
    await fetch(`${IG_GRAPH}/v21.0/me?${new URLSearchParams({ fields: "user_id,username,account_type", access_token: long.access_token })}`, {
      signal: timeout(),
    }),
    "Instagram profile",
  );
  const igId = me.user_id ?? me.id;
  if (!igId) throw new Error("Instagram did not return the account id.");
  return [
    {
      platform: "instagram",
      displayName: me.username ? `@${me.username}` : igId,
      platformAccountId: igId,
      tokens: { accessToken: long.access_token, expiresInSeconds: long.expires_in ?? 60 * 86400, scope: granted || undefined },
    },
  ];
}

// TikTok Login Kit: tokens, then the profile for the account's name and id.
async function tiktokAccounts({ id, secret }: App, redirect_uri: string, code: string): Promise<ConnectedAccount[]> {
  const token = await tiktokToken({ client_key: id, client_secret: secret, code, grant_type: "authorization_code", redirect_uri });
  if (!/video\.publish/.test(token.scope ?? "")) {
    throw new Error("Posting permission was not granted. Connect again and allow every permission TikTok shows.");
  }
  const info = await json<{ data?: { user?: { open_id?: string; display_name?: string } } }>(
    await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", {
      headers: { Authorization: `Bearer ${token.accessToken}` },
      signal: timeout(),
    }),
    "TikTok profile",
  );
  const user = info.data?.user;
  return [
    {
      platform: "tiktok",
      displayName: user?.display_name || "TikTok account",
      platformAccountId: user?.open_id || token.openId || "",
      tokens: token,
    },
  ];
}

async function tiktokToken(params: Record<string, string>): Promise<Tokens & { openId?: string }> {
  const data = await json<{ access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; open_id?: string }>(
    await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(params),
      signal: timeout(),
    }),
    "TikTok token request",
  );
  if (!data.access_token) throw new Error("TikTok did not return an access token.");
  return { accessToken: data.access_token, refreshToken: data.refresh_token, expiresInSeconds: data.expires_in, scope: data.scope, openId: data.open_id };
}

// ---- renewal ----

// Instagram (60-day token) and TikTok (rotating refresh token) renew without a new sign-in.
export async function renewTokens(env: Env, platform: Platform, accessToken: string, refreshToken: string | null): Promise<Tokens> {
  if (platform === "instagram") {
    const data = await json<{ access_token: string; expires_in?: number }>(
      await fetch(`${IG_GRAPH}/refresh_access_token?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: accessToken })}`, {
        signal: timeout(),
      }),
      "Instagram token refresh",
    );
    return { accessToken: data.access_token, expiresInSeconds: data.expires_in ?? 60 * 86400 };
  }
  if (platform === "tiktok") {
    if (!refreshToken) throw new Error("No TikTok refresh token stored. Reconnect the account.");
    const { id, secret } = requireConfig(env, "tiktok");
    // The returned refresh token replaces the stored one (rotation).
    return tiktokToken({ client_key: id, client_secret: secret, grant_type: "refresh_token", refresh_token: refreshToken });
  }
  throw new Error(`${platform} tokens are not renewed automatically.`);
}
