// The first-run flow needs an empty dashboard, so it has a file (and a database) of its own.
import { describe, expect, it } from "vitest";
import { ADMIN, TEST_PASSWORD, signIn } from "../helpers/auth";
import { api, apiOk, cookieFrom } from "../helpers/http";
import { stable } from "../helpers/stable";
import { TEST_SETUP_CODE } from "../helpers/test-env";

describe("first-run setup", () => {
  it("reports that setup is needed on an empty dashboard, then creates the admin and signs them in", async () => {
    expect((await apiOk("GET", "/api/auth/state")).needsSetup).toBe(true);

    const wrongCode = await api("POST", "/api/auth/setup", { body: { code: "nope", name: "X", email: "x@videos.test", password: TEST_PASSWORD } });
    expect(wrongCode.status).toBe(403);
    expect(wrongCode.json).toEqual({ error: "That setup code is not right." });

    const shortPassword = await api("POST", "/api/auth/setup", { body: { code: TEST_SETUP_CODE, name: "X", email: "x@videos.test", password: "short" } });
    expect(shortPassword.status).toBe(400);
    expect(shortPassword.json).toEqual({ error: "Use a password of at least 10 characters." });

    const noName = await api("POST", "/api/auth/setup", { body: { code: TEST_SETUP_CODE, email: "x@videos.test", password: TEST_PASSWORD } });
    expect(noName.json).toEqual({ error: "Enter your name." });

    const notJson = await api("POST", "/api/auth/setup", { body: "not json", headers: { "content-type": "application/json" } });
    expect(notJson.status).toBe(400);
    expect(notJson.json).toEqual({ error: "The request body must be JSON." });

    const ok = await api("POST", "/api/auth/setup", {
      body: { code: TEST_SETUP_CODE, name: ADMIN.name, email: ADMIN.email.toUpperCase(), password: TEST_PASSWORD },
    });
    expect(ok.status).toBe(200);
    expect(ok.json).toEqual({ ok: true });
    expect(ok.headers.get("set-cookie")).toMatch(/^vf_session=[A-Za-z0-9_-]+; Path=\/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000$/);

    const state = await apiOk("GET", "/api/auth/state", { cookie: cookieFrom(ok.headers) });
    expect(stable(state)).toEqual({
      needsSetup: false,
      user: {
        id: "<usr-id>",
        email: ADMIN.email,
        name: ADMIN.name,
        role: "admin",
        kind: "team",
        is_active: 1,
        has_password: 1,
        created_at: "<time>",
        theme: "system",
        avatarUrl: null,
        claudeAccess: true,
      },
    });
  });

  it("refuses a second setup once someone exists", async () => {
    await signIn("admin");
    const again = await api("POST", "/api/auth/setup", { body: { code: TEST_SETUP_CODE, name: "Other", email: "other@videos.test", password: TEST_PASSWORD } });
    expect(again.status).toBe(409);
    expect(again.json).toEqual({ error: "Setup is already done. Sign in instead." });
    expect(await apiOk("GET", "/api/auth/state")).toEqual({ needsSetup: false, user: null });
  });
});
