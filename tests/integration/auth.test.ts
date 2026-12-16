import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN, TEST_PASSWORD, acceptInvite, inviteAndSignIn, signIn } from "../helpers/auth";
import { ORIGIN, api, apiOk, arr, cookieFrom, obj, str } from "../helpers/http";
import { stable } from "../helpers/stable";

describe("sign in and out", () => {
  beforeAll(async () => {
    await signIn("admin");
  });

  it("signs in with the right password, any letter case in the email", async () => {
    const res = await api("POST", "/api/auth/login", { body: { email: ADMIN.email.toUpperCase(), password: TEST_PASSWORD } });
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ ok: true });
    const state = await apiOk("GET", "/api/auth/state", { cookie: cookieFrom(res.headers) });
    expect(obj(state.user).email).toBe(ADMIN.email);
  });

  it("refuses a wrong password and an unknown address with the same message", async () => {
    const wrong = await api("POST", "/api/auth/login", { body: { email: ADMIN.email, password: "wrong-password-1" } });
    const unknown = await api("POST", "/api/auth/login", { body: { email: "nobody@videos.test", password: "wrong-password-1" } });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.json).toEqual({ error: "Wrong email or password." });
    expect(unknown.json).toEqual(wrong.json);
    expect(wrong.headers.get("set-cookie")).toBeNull();
  });

  it("refuses an address that is not an email", async () => {
    const res = await api("POST", "/api/auth/login", { body: { email: "not-an-email", password: TEST_PASSWORD } });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "Enter a valid email address." });
  });

  it("locks an address after 8 wrong passwords, even for the right one", async () => {
    const email = "locked@videos.test";
    for (let i = 0; i < 8; i++) {
      expect((await api("POST", "/api/auth/login", { body: { email, password: `wrong-${i}-password` } })).status).toBe(401);
    }
    const locked = await api("POST", "/api/auth/login", { body: { email, password: "anything-at-all" } });
    expect(locked.status).toBe(429);
    expect(locked.json).toEqual({ error: "Too many wrong passwords. Try again in 15 minutes." });
  });

  it("signs out: clears the cookie and ends the session", async () => {
    const login = await api("POST", "/api/auth/login", { body: { email: ADMIN.email, password: TEST_PASSWORD } });
    const cookie = cookieFrom(login.headers);
    const out = await api("POST", "/api/auth/logout", { cookie });
    expect(out.status).toBe(200);
    expect(out.json).toEqual({ ok: true });
    expect(out.headers.get("set-cookie")).toBe("vf_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    expect((await apiOk("GET", "/api/auth/state", { cookie })).user).toBeNull();
    expect((await api("GET", "/api/projects", { cookie })).status).toBe(401);
  });

  it("asks to sign in on a protected route", async () => {
    const res = await api("GET", "/api/projects");
    expect(res.status).toBe(401);
    expect(res.json).toEqual({ error: "Sign in to continue." });
    const garbage = await api("GET", "/api/projects", { cookie: "vf_session=not-a-session" });
    expect(garbage.status).toBe(401);
  });

  it("changes the password only with the current one", async () => {
    const person = await inviteAndSignIn({ name: "Pat Password", email: "pat@videos.test" });
    const wrong = await api("POST", "/api/auth/password", { cookie: person.cookie, body: { current: "not-it-at-all", next: "a-new-password-1" } });
    expect(wrong.status).toBe(400);
    expect(wrong.json).toEqual({ error: "Your current password is not right." });
    expect(await apiOk("POST", "/api/auth/password", { cookie: person.cookie, body: { current: TEST_PASSWORD, next: "a-new-password-1" } })).toEqual({
      ok: true,
    });
    expect((await api("POST", "/api/auth/login", { body: { email: "pat@videos.test", password: "a-new-password-1" } })).status).toBe(200);
  });
});

describe("team and invites", () => {
  it("invites a person: the link shows who it is for, sets a password once, and signs them in", async () => {
    const admin = await signIn("admin");
    const created = await apiOk("POST", "/api/users", { cookie: admin, body: { name: "Ines Invite", email: "Ines@Videos.test" } });
    expect(stable(created)).toEqual({ id: "<usr-id>", inviteUrl: `${ORIGIN}/invite/<invite>` });
    const token = str(created.inviteUrl).split("/").pop() ?? "";

    expect(await apiOk("GET", `/api/auth/invite/${token}`)).toEqual({ name: "Ines Invite", email: "ines@videos.test", purpose: "invite" });
    const tooShort = await api("POST", `/api/auth/invite/${token}`, { body: { password: "short" } });
    expect(tooShort.status).toBe(400);

    const cookie = await acceptInvite(str(created.inviteUrl));
    expect(obj((await apiOk("GET", "/api/auth/state", { cookie })).user)).toMatchObject({ email: "ines@videos.test", role: "member", has_password: 1 });

    const reused = await api("GET", `/api/auth/invite/${token}`);
    expect(reused.status).toBe(404);
    expect(reused.json).toEqual({ error: "This link has expired or was already used. Ask an admin for a new one." });
  });

  it("refuses a second person with the same email", async () => {
    const admin = await signIn("admin");
    await apiOk("POST", "/api/users", { cookie: admin, body: { name: "Dup One", email: "dup@videos.test" } });
    const again = await api("POST", "/api/users", { cookie: admin, body: { name: "Dup Two", email: "dup@videos.test" } });
    expect(again.status).toBe(409);
    expect(again.json).toEqual({ error: "Someone already has that email." });
  });

  it("gives a reset link to someone who already has a password", async () => {
    const admin = await signIn("admin");
    const person = await inviteAndSignIn({ name: "Rita Reset", email: "rita@videos.test" });
    const link = await apiOk("POST", `/api/users/${person.id}/invite`, { cookie: admin });
    const token = str(link.inviteUrl).split("/").pop() ?? "";
    expect(await apiOk("GET", `/api/auth/invite/${token}`)).toEqual({ name: "Rita Reset", email: "rita@videos.test", purpose: "reset" });
    const unknown = await api("POST", "/api/users/usr_doesnotexist00/invite", { cookie: admin });
    expect(unknown.status).toBe(404);
    expect(unknown.json).toEqual({ error: "That person does not exist." });
  });

  it("lists the team for any member, without password hashes", async () => {
    const member = await signIn("member");
    const list = await apiOk("GET", "/api/users", { cookie: member });
    const users = list.users as unknown[];
    expect(users.length).toBeGreaterThanOrEqual(2);
    for (const u of users) {
      expect(Object.keys(obj(u as never)).sort()).toEqual([
        "avatarUrl",
        "claudeAccess",
        "created_at",
        "email",
        "has_password",
        "id",
        "is_active",
        "kind",
        "name",
        "role",
      ]);
    }
  });

  it("deactivating a person ends their sessions; the last admin cannot step down", async () => {
    const admin = await signIn("admin");
    const person = await inviteAndSignIn({ name: "Dee Activate", email: "dee@videos.test" });
    expect(await apiOk("PATCH", `/api/users/${person.id}`, { cookie: admin, body: { isActive: false } })).toEqual({ ok: true });
    expect((await api("GET", "/api/projects", { cookie: person.cookie })).status).toBe(401);
    expect((await api("POST", "/api/auth/login", { body: { email: "dee@videos.test", password: TEST_PASSWORD } })).status).toBe(401);

    const state = await apiOk("GET", "/api/auth/state", { cookie: admin });
    const self = await api("PATCH", `/api/users/${str(obj(state.user).id)}`, { cookie: admin, body: { role: "member" } });
    expect(self.status).toBe(400);
    expect(self.json).toEqual({ error: "This is the only admin. Make someone else an admin first." });
  });
});

describe("admin-only gates", () => {
  it.each([
    ["POST", "/api/users", { name: "X", email: "x2@videos.test" }],
    ["POST", "/api/claude/tokens", { name: "x" }],
    ["POST", "/api/keys", { provider: "elevenlabs", name: "x", value: "x" }],
    ["POST", "/api/admin/seed", {}],
    ["GET", "/api/connect-links", undefined],
  ])("refuses a member: %s %s", async (method, path, body) => {
    const member = await signIn("member");
    const res = await api(method, path, { cookie: member, body });
    expect(res.status).toBe(403);
    expect(res.json).toEqual({ error: "Only an admin can do that." });
  });
});

describe("cross-site writes", () => {
  it("blocks a cookie write from another site, allows the same site and reads from anywhere", async () => {
    const admin = await signIn("admin");
    const blocked = await api("POST", "/api/skills", { cookie: admin, origin: "https://evil.example", body: { name: "Nope" } });
    expect(blocked.status).toBe(403);
    expect(blocked.json).toEqual({ error: "Cross-site request blocked." });

    // An Origin that is not a URL (a sandboxed page sends "null") is refused the same way, not a server error.
    for (const origin of ["null", "not a url"]) {
      const odd = await api("POST", "/api/skills", { cookie: admin, origin, body: { name: "Nope" } });
      expect(odd.status).toBe(403);
      expect(odd.json).toEqual({ error: "Cross-site request blocked." });
    }

    const sameSite = await api("POST", "/api/skills", { cookie: admin, origin: ORIGIN, body: { name: "Same site skill", body: "x" } });
    expect(sameSite.status).toBe(200);

    expect((await api("GET", "/api/skills", { cookie: admin, origin: "https://evil.example" })).status).toBe(200);
    // Even a sign-in from another site is blocked (the middleware runs before the auth routes).
    const login = await api("POST", "/api/auth/login", { origin: "https://evil.example", body: { email: ADMIN.email, password: TEST_PASSWORD } });
    expect(login.status).toBe(403);
  });
});

describe("theme", () => {
  it("asks to sign in first", async () => {
    const res = await api("PUT", "/api/auth/theme", { body: { theme: "dark" } });
    expect(res.status).toBe(401);
    expect(res.json).toEqual({ error: "Sign in to continue." });
  });

  it("starts at system, saves a choice on the signed-in person only, and returns it in the state", async () => {
    const person = await inviteAndSignIn({ name: "Theo Theme", email: "theo@videos.test" });
    const admin = await signIn("admin");
    expect(obj((await apiOk("GET", "/api/auth/state", { cookie: person.cookie })).user).theme).toBe("system");

    expect(await apiOk("PUT", "/api/auth/theme", { cookie: person.cookie, body: { theme: "dark" } })).toEqual({ ok: true, theme: "dark" });
    expect(obj((await apiOk("GET", "/api/auth/state", { cookie: person.cookie })).user).theme).toBe("dark");
    expect(obj((await apiOk("GET", "/api/auth/state", { cookie: admin })).user).theme).toBe("system");

    expect(await apiOk("PUT", "/api/auth/theme", { cookie: person.cookie, body: { theme: "light" } })).toEqual({ ok: true, theme: "light" });
    expect(obj((await apiOk("GET", "/api/auth/state", { cookie: person.cookie })).user).theme).toBe("light");
    // The team list stays as it was: the theme is the person's own setting.
    const listed = arr((await apiOk("GET", "/api/users", { cookie: admin })).users).map((u) => obj(u));
    expect(listed.find((u) => u.id === person.id)).not.toHaveProperty("theme");
  });

  it.each([[{ theme: "blue" }], [{ theme: "DARK" }], [{}], [{ theme: 1 }]])("refuses %j", async (body) => {
    const cookie = await signIn("member");
    const res = await api("PUT", "/api/auth/theme", { cookie, body });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "Pick a theme: light, dark or system." });
  });

  it("refuses a body that is not JSON", async () => {
    const cookie = await signIn("member");
    const res = await api("PUT", "/api/auth/theme", { cookie, body: "dark", headers: { "content-type": "application/json" } });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "The request body must be JSON." });
  });
});
