// The Worker's route table, read from the assembled app (src/worker/index.ts). Lists are sorted
// (method + path), so moving a route between files does not change a snapshot; only adding,
// removing or re-gating one does.
import { app } from "../../src/worker/index";

export interface RouteEntry {
  method: string;
  path: string;
  /** Middleware names on the way (sameOrigin, requireUser, requireAdmin), empty for plain handlers. */
  handler: string;
}

interface HonoRoute {
  method: string;
  path: string;
  handler: { name: string };
}

/** Every handler and middleware, as Hono holds them, in registration order. */
export function rawRouteTable(): RouteEntry[] {
  // Hono stores the dashboard's catch-all, registered as "*", as "/*"; list it as written.
  return (app.routes as readonly HonoRoute[]).map((r) => ({ method: r.method, path: r.path === "/*" ? "*" : r.path, handler: r.handler.name }));
}

const MIDDLEWARE = new Set(["sameOrigin", "requireUser", "creatorGate", "requireAdmin", "requireAdminOrCreator"]);

const byMethodAndPath = (a: { method: string; path: string }, b: { method: string; path: string }) =>
  a.path === b.path ? (a.method < b.method ? -1 : a.method > b.method ? 1 : 0) : a.path < b.path ? -1 : 1;

/** The endpoints (method + path), one entry each, without middleware entries, sorted by path then method. */
export function endpoints(): { method: string; path: string }[] {
  const seen = new Set<string>();
  const out: { method: string; path: string }[] = [];
  for (const r of rawRouteTable()) {
    if (MIDDLEWARE.has(r.handler)) continue;
    const key = `${r.method} ${r.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ method: r.method, path: r.path });
  }
  return out.sort(byMethodAndPath);
}

// A Hono path pattern as a regular expression: `*` is anything, `:name` one segment.
const patternOf = (path: string) =>
  new RegExp(
    `^${path
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/:[a-z]+/gi, "[^/]+")}$`,
    "i",
  );
const concrete = (path: string) => path.replace(/:[a-z]+/gi, "x");

/**
 * For each endpoint, the middleware that runs before its handler: every middleware entry
 * registered earlier whose method and path match it (Hono runs matching handlers in
 * registration order). Sorted by path then method.
 */
export function middlewarePerRoute(): { method: string; path: string; middleware: string[] }[] {
  const table = rawRouteTable();
  const out: { method: string; path: string; middleware: string[] }[] = [];
  const seen = new Set<string>();
  table.forEach((r, i) => {
    if (MIDDLEWARE.has(r.handler)) return;
    const key = `${r.method} ${r.path}`;
    if (seen.has(key)) return;
    seen.add(key);
    const middleware = table
      .slice(0, i)
      .filter((m) => MIDDLEWARE.has(m.handler))
      .filter((m) => (m.method === "ALL" || m.method === r.method) && patternOf(m.path).test(concrete(r.path)))
      .map((m) => m.handler);
    out.push({ method: r.method, path: r.path, middleware: [...new Set(middleware)] });
  });
  return out.sort(byMethodAndPath);
}
