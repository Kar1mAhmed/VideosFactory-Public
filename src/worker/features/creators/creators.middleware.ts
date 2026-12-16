// The HTTP gate of creators: mounted after requireUser, it lets a creator reach only the routes in
// CREATOR_ROUTES and only with things that are theirs, and the Claude routes only when an admin
// turned Claude on for them. The team passes straight through.
import type { MiddlewareHandler } from "hono";
import { type AppEnv, hasClaudeAccess } from "../../platform/env";
import { fail } from "../../platform/errors";
import { readJson } from "../../platform/http";
import { matchCreatorRoute } from "./creators.rules";
import { checkRequestRefs } from "./creators.service";

export const creatorGate: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get("user");
  if (user.kind !== "creator") return next();
  // The path as the /api router sees it.
  const path = new URL(c.req.url).pathname.replace(/^\/api(?=\/)/, "");
  const match = matchCreatorRoute(c.req.method, path);
  if (!match) throw fail(403, "This part of the dashboard is for the team. A creator account reaches only its own work.");
  if (match.route.claude && !hasClaudeAccess(user)) throw fail(403, "Claude is not turned on for your account. Ask an admin to turn it on.");
  await checkRequestRefs(c.env, user.id, match.route, {
    params: match.params,
    query: (name) => c.req.query(name),
    // Hono keeps the parsed body, so the route reads the same JSON again.
    body: () => readJson(c),
  });
  await next();
};
