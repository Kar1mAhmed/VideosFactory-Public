// The HTTP side of sessions: the session cookie, and the middleware that gates the API
// (sameOrigin, requireUser, requireAdmin). The rules behind them are in auth.service.ts.
import type { Context, MiddlewareHandler } from "hono";
import type { AppEnv } from "../../platform/env";
import { fail } from "../../platform/errors";
import { SESSION_DAYS, type SessionUserRow, createSession, endSession as deleteSessionOf, userForSession } from "./auth.service";

const COOKIE = "vf_session";

function readCookie(c: Context, name: string): string | null {
  const header = c.req.header("cookie") ?? "";
  for (const part of header.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return rest.join("=");
  }
  return null;
}

/** Starts a session for the user and sets its cookie on the response. */
export async function startSession(c: Context<AppEnv>, userId: string): Promise<void> {
  const token = await createSession(c.env, userId);
  c.header("Set-Cookie", `${COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`);
}

/** Ends the request's session, if any, and clears the cookie. */
export async function endSession(c: Context<AppEnv>): Promise<void> {
  const token = readCookie(c, COOKIE);
  if (token) await deleteSessionOf(c.env, token);
  c.header("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}

/** The signed-in user of the request, or null. */
export async function currentUser(c: Context<AppEnv>): Promise<SessionUserRow | null> {
  const token = readCookie(c, COOKIE);
  if (!token) return null;
  return userForSession(c.env, token);
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = await currentUser(c);
  if (!user) throw fail(401, "Sign in to continue.");
  c.set("user", user);
  await next();
};

export const requireAdmin: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (c.get("user").role !== "admin") throw fail(403, "Only an admin can do that.");
  await next();
};

/** An admin, or a creator acting on their own work: a creator reaches a route only through the
 * creator gate (features/creators), which has already checked that what the route touches is theirs. */
export const requireAdminOrCreator: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get("user");
  if (user.role !== "admin" && user.kind !== "creator") throw fail(403, "Only an admin can do that.");
  await next();
};

// Cookie-authenticated writes must come from our own pages.
function hostOf(url: string): string | null {
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export const sameOrigin: MiddlewareHandler<AppEnv> = async (c, next) => {
  const method = c.req.method;
  if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
    const origin = c.req.header("origin");
    // An Origin that is not a URL ("null" from a sandboxed page or a file) is cross-site too.
    if (origin && hostOf(origin) !== new URL(c.req.url).host) throw fail(403, "Cross-site request blocked.");
  }
  await next();
};
