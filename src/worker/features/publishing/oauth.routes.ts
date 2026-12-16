// HTTP routes of connecting accounts by signing in: the "Connect with ..." starts (admins), a
// connect link's "Sign in with Google" start and the OAuth callbacks (public). The state cookie
// ties a callback to the browser that started it and says who it is for: "p" (admin, project
// id) or "i" (connect link token).
import { type Context, Hono } from "hono";
import type { ErrorResponse } from "../../../../shared/contracts/common";
import type { AppEnv } from "../../platform/env";
import { text } from "../../platform/validate";
import { currentUser, requireAdminOrCreator } from "../auth";
import {
  completeGoogleSignIn,
  completeProviderSignIn,
  connectLinkSignIn,
  connectTarget,
  googleSignInUrl,
  isOAuthProvider,
  newOAuthState,
  providerConnectTarget,
  providerLabel,
  providerSignInUrl,
  type GoogleSignIn,
} from "./oauth.service";

const OAUTH_COOKIE = "vf_oauth";

function startOAuthCookie(c: Context<AppEnv>, nonce: string, kind: "p" | "i", value: string) {
  c.header("Set-Cookie", `${OAUTH_COOKIE}=${nonce}.${kind}.${encodeURIComponent(value)}; Path=/api/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=900`);
}

const clearOAuthCookie = (c: Context<AppEnv>) => c.header("Set-Cookie", `${OAUTH_COOKIE}=; Path=/api/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);

/** The state cookie's three parts: nonce, kind, and the project id or link token. */
function readOAuthCookie(c: Context<AppEnv>): { nonce: string | undefined; kind: string | undefined; value: string } {
  const raw =
    (c.req.header("cookie") ?? "")
      .split(/;\s*/)
      .find((p) => p.startsWith(`${OAUTH_COOKIE}=`))
      ?.slice(OAUTH_COOKIE.length + 1) ?? "";
  const [nonce, kind, encoded] = raw.split(".");
  return { nonce, kind, value: encoded ? decodeURIComponent(encoded) : "" };
}

const messageOf = (err: unknown) => (err instanceof Error ? err.message : String(err));

export const oauthPublicRoutes = new Hono<AppEnv>();

// A connect link's "Sign in with Google" button.
oauthPublicRoutes.get("/connect/:token/start", async (c) => {
  const token = c.req.param("token");
  const state = await connectLinkSignIn(c.env, token);
  if (state === "unusable") return c.redirect(`/connect/${encodeURIComponent(token)}`);
  if (state === "not-configured") {
    return c.redirect(
      `/connect/${encodeURIComponent(token)}?oauth_error=${encodeURIComponent("Google sign-in is not set up on our side yet. Tell the person who sent you the link.")}`,
    );
  }
  const nonce = newOAuthState();
  startOAuthCookie(c, nonce, "i", token);
  return c.redirect(googleSignInUrl(c.env, new URL(c.req.url).origin, nonce));
});

oauthPublicRoutes.get("/oauth/google/callback", async (c) => {
  const { nonce, kind, value } = readOAuthCookie(c);
  // Where to send the person back: admins to the project's Distribution tab, link users to the link page.
  const back = (query: string) => {
    clearOAuthCookie(c);
    if (kind === "i" && value) return c.redirect(`/connect/${encodeURIComponent(value)}?${query}`);
    if (kind === "p" && value) return c.redirect(`/projects/${encodeURIComponent(value)}/distribution?${query}`);
    return c.redirect(`/publishing?view=channels&${query}`);
  };
  const failWith = (message: string) => back(`oauth_error=${encodeURIComponent(message)}`);

  if (c.req.query("error")) return failWith(c.req.query("error") === "access_denied" ? "You cancelled the Google sign-in." : (c.req.query("error") ?? ""));
  const code = c.req.query("code");
  if (!nonce || !value || (kind !== "p" && kind !== "i") || c.req.query("state") !== nonce || !code) {
    return failWith("The sign-in expired or was started in another browser. Try again.");
  }

  try {
    const signIn: GoogleSignIn = kind === "p" ? { kind, projectId: value, user: await currentUser(c) } : { kind, token: value };
    const done = await completeGoogleSignIn(c.env, signIn, code, new URL(c.req.url).origin);
    // Connected either way; flag it when the analytics permission was unticked (no watch time).
    return back(`connected=youtube&channel=${encodeURIComponent(done.channel)}${done.analytics ? "" : "&warn=analytics"}`);
  } catch (err) {
    return failWith(messageOf(err));
  }
});

// Facebook, Instagram and TikTok sign-in (admins, from a project's Distribution tab).
oauthPublicRoutes.get("/oauth/:provider/callback", async (c) => {
  const provider = c.req.param("provider");
  if (!isOAuthProvider(provider)) return c.json({ error: "Not found" } satisfies ErrorResponse, 404);
  const label = providerLabel(provider);
  const { nonce, kind, value: projectId } = readOAuthCookie(c);
  const back = (query: string) => {
    clearOAuthCookie(c);
    return c.redirect(projectId ? `/projects/${encodeURIComponent(projectId)}/distribution?${query}` : `/publishing?view=channels&${query}`);
  };
  const failWith = (message: string) => back(`oauth_error=${encodeURIComponent(message)}`);

  const denied = c.req.query("error");
  if (denied) {
    const why = c.req.query("error_description") || c.req.query("error_reason") || denied;
    return failWith(/denied|cancel/i.test(why) || /denied/i.test(denied) ? `You cancelled the ${label} sign-in.` : why);
  }
  const code = c.req.query("code");
  // Say which part is missing, so a setup problem is not mistaken for an expired sign-in.
  if (!code)
    return failWith(`${label} came back without a sign-in. If ${label} showed an error page, fix what it says in the app settings, then click Connect again.`);
  if (!nonce || kind !== "p" || !projectId)
    return failWith("The sign-in took longer than 15 minutes or was started in another browser. Click Connect again and finish it in this browser.");
  if (c.req.query("state") !== nonce) return failWith("This was an older sign-in attempt. Click Connect again and finish only the newest one.");
  try {
    const done = await completeProviderSignIn(c.env, provider, { projectId, user: await currentUser(c), code, origin: new URL(c.req.url).origin });
    return back(`connected=${done.platform}&channel=${encodeURIComponent(done.names)}`);
  } catch (err) {
    return failWith(messageOf(err));
  }
});

export const oauthRoutes = new Hono<AppEnv>();

// The callbacks are public (above), because connect links are used by people without a
// dashboard account.

oauthRoutes.get("/social-accounts/google/connect", requireAdminOrCreator, async (c) => {
  const projectId = await connectTarget(c.env, text(c.req.query("project"), 80));
  const nonce = newOAuthState();
  startOAuthCookie(c, nonce, "p", projectId);
  return c.redirect(googleSignInUrl(c.env, new URL(c.req.url).origin, nonce));
});

oauthRoutes.get("/social-accounts/:provider/connect", requireAdminOrCreator, async (c) => {
  const { provider, projectId } = await providerConnectTarget(c.env, c.req.param("provider"), text(c.req.query("project"), 80));
  const nonce = newOAuthState();
  startOAuthCookie(c, nonce, "p", projectId);
  return c.redirect(providerSignInUrl(c.env, provider, new URL(c.req.url).origin, nonce));
});
