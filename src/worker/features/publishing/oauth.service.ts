// Connecting accounts by signing in: Google (YouTube) for admins and for connect links, and
// Facebook, Instagram and TikTok for admins. The routes hold the state cookie and the
// redirects; this holds what a finished sign-in must have and stores the accounts.
import { OAUTH_PROVIDERS, type OAuthProvider } from "../../../../shared/contracts/publishing";
import { exchangeGoogleCode, googleAuthUrl, googleConfigured, youtubeChannel } from "../../integrations/google";
import { PROVIDER_LABEL, connectWithCode, providerAuthUrl } from "../../integrations/platform-auth";
import { randomToken } from "../../platform/crypto";
import { actorOf, type Env, type User } from "../../platform/env";
import { fail } from "../../platform/errors";
import { logActivity } from "../activity";
import { getProjectRow } from "../projects";
import { findConnectLink, markConnectLinkUsed, usableConnectLink } from "./invites.service";
import { connectAccount } from "./social.service";

/** The random value that ties a sign-in's callback to the browser that started it. */
export const newOAuthState = (): string => randomToken(24);

export const isOAuthProvider = (p: string): p is OAuthProvider => OAUTH_PROVIDERS.some((o) => o === p);

export const providerLabel = (provider: OAuthProvider): string => PROVIDER_LABEL[provider];

/** The project an admin connects an account to (by id or slug). */
export async function connectTarget(env: Env, projectRef: string): Promise<string> {
  return (await getProjectRow(env, projectRef)).id;
}

/** The provider and project of an admin's "Connect with ..." click; 404 for an unknown platform. */
export async function providerConnectTarget(env: Env, provider: string, projectRef: string): Promise<{ provider: OAuthProvider; projectId: string }> {
  if (!isOAuthProvider(provider)) throw fail(404, "Unknown platform.");
  return { provider, projectId: await connectTarget(env, projectRef) };
}

export const googleSignInUrl = (env: Env, origin: string, state: string): string => googleAuthUrl(env, origin, state);

export const providerSignInUrl = (env: Env, provider: OAuthProvider, origin: string, state: string): string => providerAuthUrl(env, provider, origin, state);

/** Whether a connect link's "Sign in with Google" can start: the link works and Google is set up. */
export async function connectLinkSignIn(env: Env, token: string): Promise<"unusable" | "not-configured" | "ready"> {
  const link = await findConnectLink(env, token);
  try {
    usableConnectLink(link);
  } catch {
    return "unusable";
  }
  return googleConfigured(env) ? "ready" : "not-configured";
}

const ADMIN_FIRST = "Sign in to the dashboard as an admin first.";

/** Who may connect an account to a project by signing in: an admin, or the creator who owns it. */
const mayConnect = (user: User | null, project: { owner_id: string | null }): user is User =>
  Boolean(user && (user.role === "admin" || (user.kind === "creator" && project.owner_id === user.id)));

/** Who a Google sign-in is for: an admin (kind "p", the project id) or a connect link
 *  (kind "i", the link's token). */
export type GoogleSignIn = { kind: "p"; projectId: string; user: User | null } | { kind: "i"; token: string };

/**
 * Finishes a Google sign-in: checks who may connect, exchanges the code, insists on a refresh
 * token, upload permission and a YouTube channel, then stores the channel and logs it.
 * Throws with the message to show the person.
 */
export async function completeGoogleSignIn(env: Env, signIn: GoogleSignIn, code: string, origin: string): Promise<{ channel: string; analytics: boolean }> {
  let projectId: string;
  let connectedBy: string;
  let linkId: string | null = null;
  if (signIn.kind === "p") {
    const user = signIn.user;
    if (!user || (user.role !== "admin" && user.kind !== "creator")) throw new Error(ADMIN_FIRST);
    const project = await getProjectRow(env, signIn.projectId);
    if (!mayConnect(user, project)) throw new Error(ADMIN_FIRST);
    projectId = project.id;
    connectedBy = user.name;
  } else {
    const link = usableConnectLink(await findConnectLink(env, signIn.token));
    projectId = link.project_id;
    connectedBy = `Connect link${link.label ? `: ${link.label}` : ""}`;
    linkId = link.id;
  }

  const tokens = await exchangeGoogleCode(env, code, origin);
  if (!tokens.refreshToken)
    throw new Error("Google did not return a refresh token. Remove Videos Factory's access at myaccount.google.com/permissions and connect again.");
  if (!/youtube\.upload/.test(tokens.scope ?? "")) throw new Error("Upload permission was not granted. Connect again and tick every box Google shows.");
  const channel = await youtubeChannel(tokens.accessToken);
  if (!channel) throw new Error("This Google account has no YouTube channel. Pick the account or brand account that owns the channel.");

  const account = await connectAccount(env, projectId, "youtube", { displayName: channel.title, platformAccountId: channel.id, connectedBy, tokens });
  if (linkId) await markConnectLinkUsed(env, linkId);
  await logActivity(
    env,
    { kind: signIn.kind === "p" ? "user" : "system", id: null, name: connectedBy },
    { action: "saved", entityType: "settings", summary: `Connected YouTube channel ${channel.title} to ${account.project_name ?? ""}` },
  );
  // Connected either way; the caller flags it when the analytics permission was unticked (no watch time).
  return { channel: channel.title, analytics: /yt-analytics\.readonly/.test(tokens.scope ?? "") };
}

/**
 * Finishes a Facebook, Instagram or TikTok sign-in for an admin: every account the sign-in
 * returns (Facebook can return several Pages, each with its Instagram) is stored, and logged.
 * New accounts go to the project. Facebook grants many accounts at once, so one that is already
 * connected stays in its own project (the names say where); Instagram and TikTok return the one
 * account the person chose, which moves to the project. Throws with the message to show the person.
 */
export async function completeProviderSignIn(
  env: Env,
  provider: OAuthProvider,
  input: { projectId: string; user: User | null; code: string; origin: string },
): Promise<{ platform: string; names: string }> {
  const user = input.user;
  if (!user || (user.role !== "admin" && user.kind !== "creator")) throw new Error(ADMIN_FIRST);
  const project = await getProjectRow(env, input.projectId);
  if (!mayConnect(user, project)) throw new Error(ADMIN_FIRST);
  const found = await connectWithCode(env, provider, input.code, input.origin);
  const labels: string[] = [];
  for (const a of found) {
    const account = await connectAccount(
      env,
      project.id,
      a.platform,
      { displayName: a.displayName, platformAccountId: a.platformAccountId, connectedBy: user.name, tokens: a.tokens },
      { moveExisting: provider !== "facebook" },
    );
    labels.push(account.project_id === project.id ? a.displayName : `${a.displayName} (stays in ${account.project_name ?? "its project"})`);
  }
  const names = labels.join(", ");
  await logActivity(env, actorOf(user), {
    action: "saved",
    entityType: "settings",
    summary: `Connected ${PROVIDER_LABEL[provider]} ${names} to ${project.name}`,
  });
  return { platform: found[0].platform, names };
}
