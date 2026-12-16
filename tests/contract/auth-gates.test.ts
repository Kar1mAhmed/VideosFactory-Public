// Pins, for every route in the route table (generated from it, not listed by hand), the
// status it answers with no session and with a signed-in member. Path parameters get
// harmless placeholder values, so most of these are "not found" answers: what is pinned is
// which gate a request meets first (public, 401, 403 for admins only, signed-link 403...).
// Routes are swept in sorted order (method + path), so the files do not depend on which
// source file registers a route.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { blockedRequests, resetFetchMocks } from "../helpers/fetch-mock";
import { api } from "../helpers/http";
import { endpoints } from "../helpers/routes";

const concretePath = (path: string) =>
  path
    .replace(/^\*$/, "/no-such-page")
    .replace(/\/\*$/, "/no-such-endpoint")
    .replace(/:([a-z]+)/gi, (_, name: string) => `placeholder-${name.toLowerCase()}`);

// A member firing these would change the test's own session, not reveal a gate.
const MEMBER_SKIP = new Set(["POST /api/auth/logout"]);

async function statusLine(method: string, path: string, cookie?: string): Promise<string> {
  resetFetchMocks();
  const verb = method === "ALL" ? "GET" : method;
  const res = await api(verb, concretePath(path), { cookie });
  // The fetch guard blocks every outside call; say so if a route tried one.
  const outside = blockedRequests().length ? `  (tried ${blockedRequests().length} outside call(s), blocked)` : "";
  return `${method.padEnd(6)} ${path} -> ${res.status}${outside}`;
}

describe("auth gates on every route", () => {
  let member = "";

  beforeAll(async () => {
    await signIn("admin"); // setup is done, as on a live dashboard
    member = await signIn("member");
  });

  it("answers a request without a session the same way", async () => {
    const lines: string[] = [];
    for (const r of endpoints()) lines.push(await statusLine(r.method, r.path));
    await expect(lines.join("\n") + "\n").toMatchFileSnapshot("__snapshots__/auth-gates-signed-out.txt");
  });

  it("answers a signed-in member the same way (GET routes, and other methods with no body)", async () => {
    const lines: string[] = [];
    for (const r of endpoints()) {
      if (MEMBER_SKIP.has(`${r.method} ${r.path}`)) continue;
      lines.push(await statusLine(r.method, r.path, member));
    }
    await expect(lines.join("\n") + "\n").toMatchFileSnapshot("__snapshots__/auth-gates-member.txt");
  });

  it("keeps the member signed in through the whole sweep", async () => {
    const state = await api("GET", "/api/auth/state", { cookie: member });
    expect(state.json?.user).toMatchObject({ email: "member@videos.test", role: "member" });
  });
});
