// Sign-in tokens of connected accounts are encrypted at rest with TOKEN_KEY: what is stored is
// ciphertext, the platform still receives the real token, tokens stored before encryption are
// sealed by the cron, and nothing changes while the key is not set. Its own file, because sealing
// touches every account in the database.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { sealStoredTokens } from "../../src/worker/features/publishing";
import { app } from "../../src/worker/index";
import type { Env } from "../../src/worker/platform/env";
import { signIn } from "../helpers/auth";
import { mockFetch, resetFetchMocks } from "../helpers/fetch-mock";
import { ORIGIN, apiOk, obj, str, type JsonObject } from "../helpers/http";
import { seedProject } from "../helpers/seed";

const TOKEN_KEY = "test-token-key-9f1c2b7e4d5a6f8091a2b3c4d5e6f708";
const keyed = { ...env, TIKTOK_CLIENT_KEY: "tiktok-key", TIKTOK_CLIENT_SECRET: "tiktok-secret", TOKEN_KEY } as Env;

let admin = "";
let authHeaders: string[] = [];
let guarded: typeof fetch;

beforeAll(async () => {
  admin = await signIn("admin");
  // Record the Authorization header of every outgoing request, then hand it to the mocks.
  guarded = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    authHeaders.push(new Headers(init?.headers).get("authorization") ?? "");
    return guarded(input, init);
  }) as typeof fetch;
});
afterAll(() => {
  globalThis.fetch = guarded;
});
afterEach(() => {
  authHeaders = [];
  resetFetchMocks();
});

/** A request to the app with a chosen environment (SELF has no TOKEN_KEY). */
async function callAs(withEnv: Env, method: string, path: string, body?: unknown): Promise<JsonObject> {
  const headers = new Headers({ cookie: admin });
  if (body !== undefined) headers.set("content-type", "application/json");
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`${ORIGIN}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), withEnv, ctx);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  if (res.status !== 200) throw new Error(`${method} ${path} returned ${res.status}: ${text.slice(0, 300)}`);
  return JSON.parse(text) as JsonObject;
}

async function tiktokAccount(name: string): Promise<string> {
  const project = await seedProject();
  const account = obj(
    (
      await apiOk("POST", "/api/social-accounts", {
        cookie: admin,
        body: { projectId: str(project.id), platform: "tiktok", displayName: name, platformAccountId: `tt-${name}` },
      })
    ).account,
  );
  return str(account.id);
}

const stored = (id: string) =>
  env.DB.prepare("SELECT access_token_enc AS access, refresh_token_enc AS refresh FROM social_accounts WHERE id = ?")
    .bind(id)
    .first<{ access: string | null; refresh: string | null }>();

function mockCreatorInfo(): void {
  mockFetch("https://open.tiktokapis.com/v2/post/publish/creator_info/query/", () =>
    Response.json({ data: { creator_nickname: "Octo", creator_username: "octo", privacy_level_options: ["SELF_ONLY"] }, error: { code: "ok" } }),
  );
}

describe("sign-in tokens at rest", () => {
  it("are stored encrypted, and the platform still gets the real token", async () => {
    const id = await tiktokAccount("Sealed");
    await callAs(keyed, "POST", `/api/social-accounts/${id}/tokens`, {
      accessToken: "tt-secret-access",
      refreshToken: "tt-secret-refresh",
      expiresInSeconds: 86400,
    });

    const row = await stored(id);
    expect(row?.access).toMatch(/^enc1:/);
    expect(row?.refresh).toMatch(/^enc1:/);
    expect(JSON.stringify(row)).not.toMatch(/tt-secret/);

    // The account list never carries a token, sealed or not.
    expect(JSON.stringify(await callAs(keyed, "GET", "/api/social-accounts"))).not.toMatch(/enc1:|tt-secret/);

    mockCreatorInfo();
    await callAs(keyed, "GET", `/api/social-accounts/${id}/tiktok-creator`);
    expect(authHeaders).toEqual(["Bearer tt-secret-access"]);
  });

  it("stored before encryption are sealed by the cron once the key is set, and still work", async () => {
    const id = await tiktokAccount("Old");
    // Saved through the Worker without TOKEN_KEY: stored as it is.
    await apiOk("POST", `/api/social-accounts/${id}/tokens`, {
      cookie: admin,
      body: { accessToken: "tt-old-access", refreshToken: "tt-old-refresh", expiresInSeconds: 86400 },
    });
    expect(await stored(id)).toEqual({ access: "tt-old-access", refresh: "tt-old-refresh" });

    expect(await sealStoredTokens({ ...keyed, TOKEN_KEY: "" })).toBe(0);
    expect(await sealStoredTokens(keyed)).toBeGreaterThanOrEqual(1);
    expect(await sealStoredTokens(keyed)).toBe(0);
    const row = await stored(id);
    expect([row?.access, row?.refresh].every((v) => v?.startsWith("enc1:"))).toBe(true);

    mockCreatorInfo();
    await callAs(keyed, "GET", `/api/social-accounts/${id}/tiktok-creator`);
    expect(authHeaders).toEqual(["Bearer tt-old-access"]);
  });

  it("refuses to use a sealed token when the key is gone, with the reason", async () => {
    const id = await tiktokAccount("Lost key");
    await callAs(keyed, "POST", `/api/social-accounts/${id}/tokens`, { accessToken: "tt-x", expiresInSeconds: 86400 });
    await expect(callAs({ ...keyed, TOKEN_KEY: "" }, "GET", `/api/social-accounts/${id}/tiktok-creator`)).rejects.toThrow(/TOKEN_KEY is not set/);
    expect(authHeaders).toEqual([]);
  });
});
