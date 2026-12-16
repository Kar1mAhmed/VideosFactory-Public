// A stand-in for the dashboard's API in UI tests: `fetch` answers from a table of routes and keeps
// every request (method, path under /api, JSON body), so a test checks what was really sent instead
// of mocking a feature's api.ts. Call `vi.restoreAllMocks()` after each test.
import { vi } from "vitest";

export interface FetchCall {
  method: string;
  /** The path under /api, with its query: "/projects/p1?x=1". */
  path: string;
  /** The parsed JSON body, or undefined. */
  body: unknown;
}

/** What a route answers: a JSON body (status 200), a Response (`reply`), or a function of the call. */
export type RouteAnswer = unknown | Response | ((call: FetchCall) => unknown | Response | Promise<unknown | Response>);

/** A JSON answer with a status: `reply(409, { error: "Someone saved meanwhile." })`. */
export const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/**
 * Replaces `fetch`. Keys are "METHOD /path" (exact, query included) or end in "*" to match a prefix.
 * A request no route matches is answered 404 with an error naming it, so a test sees it fail.
 */
export function stubApi(routes: Record<string, RouteAnswer>) {
  const calls: FetchCall[] = [];
  const spy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const path = url.replace(/^https?:\/\/[^/]+/, "").replace(/^\/api/, "");
    const method = (init?.method ?? "GET").toUpperCase();
    const body = typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined;
    const call = { method, path, body };
    calls.push(call);
    const key = `${method} ${path}`;
    const match = key in routes ? key : Object.keys(routes).find((k) => k.endsWith("*") && key.startsWith(k.slice(0, -1)));
    if (match === undefined) return reply(404, { error: `No stub for ${key}` });
    const route = routes[match];
    const answer = typeof route === "function" ? await (route as (c: FetchCall) => unknown)(call) : route;
    return answer instanceof Response ? answer : reply(200, answer);
  });
  return {
    spy,
    calls,
    /** The requests that change something (not GET). */
    writes: () => calls.filter((c) => c.method !== "GET"),
    /** The requests to one "METHOD /path". */
    to: (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key),
  };
}
