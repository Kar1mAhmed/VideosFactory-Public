// Channel accounts: admins add, change and remove the email, username, phone number and password a
// channel is signed up with; everyone signed in reads the list, which never holds a password or its
// ciphertext; only an admin reveals one, each reveal (and every set, change and removal) is logged;
// a password is stored sealed with TOKEN_KEY and refused without it; and no MCP tool touches them.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { app } from "../../src/worker/index";
import type { Env } from "../../src/worker/platform/env";
import { ADMIN, signIn } from "../helpers/auth";
import { ORIGIN, api, arr, obj, str, type JsonObject, type JsonValue } from "../helpers/http";
import { mcpOk, mcpRequest } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

const TOKEN_KEY = "test-token-key-for-channel-accounts-0123456789";
const keyed = { ...env, TOKEN_KEY } as Env;
const SECRET = "Sup3r secret pass!";

let admin = "";
let member = "";
let projectId = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  projectId = str((await seedProject()).id);
});

/** A request to the app with a chosen environment (SELF has no TOKEN_KEY). */
async function call(
  cookie: string,
  method: string,
  path: string,
  body?: unknown,
  withEnv: Env = keyed,
): Promise<{ status: number; json: JsonObject; text: string }> {
  const headers = new Headers({ cookie });
  if (body !== undefined) headers.set("content-type", "application/json");
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`${ORIGIN}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }), withEnv, ctx);
  await waitOnExecutionContext(ctx);
  const text = await res.text();
  return { status: res.status, json: text.startsWith("{") ? (JSON.parse(text) as JsonObject) : {}, text };
}

async function ok(cookie: string, method: string, path: string, body?: unknown): Promise<JsonObject> {
  const res = await call(cookie, method, path, body);
  if (res.status !== 200) throw new Error(`${method} ${path} returned ${res.status}: ${res.text.slice(0, 300)}`);
  return res.json;
}

const add = async (body: JsonObject) => obj((await ok(admin, "POST", "/api/channel-accounts", body)).account);
const storedPassword = async (id: string) =>
  (await env.DB.prepare("SELECT password_enc FROM channel_accounts WHERE id = ?").bind(id).first<{ password_enc: string | null }>())?.password_enc ?? null;
const auditOf = async (cookie: string, accountId: JsonValue | undefined) =>
  arr((await ok(cookie, "GET", "/api/channel-accounts/audit")).entries)
    .map(obj)
    .filter((e) => obj(e.account).id === accountId);

describe("channel accounts", () => {
  it("keep a Snapchat account (migration 0047), which any member can list and which never shows a password", async () => {
    const a = await add({ platform: "snapchat", channel: "Snap set", email: "snap@example.com", password: SECRET, projectId });
    expect(a.platform).toBe("snapchat");
    const list = await ok(member, "GET", "/api/channel-accounts");
    const found = arr(list.accounts)
      .map(obj)
      .find((x) => x.id === a.id);
    expect(found?.platform).toBe("snapchat");
    expect(obj(found?.project).id).toBe(projectId);
    expect(JSON.stringify(list)).not.toContain(SECRET);
    expect((await call(admin, "POST", "/api/channel-accounts", { platform: "myspace", channel: "no" })).status).toBe(400);
  });

  it("need a session, and only an admin changes them", async () => {
    expect((await api("GET", "/api/channel-accounts")).status).toBe(401);
    expect((await api("POST", "/api/channel-accounts", { body: { channel: "x" } })).status).toBe(401);
    expect((await api("POST", "/api/channel-accounts/cha_x/reveal")).status).toBe(401);
    expect((await call(member, "POST", "/api/channel-accounts", { platform: "youtube", channel: "Mine" })).status).toBe(403);
    const a = await add({ platform: "youtube", channel: "Members cannot touch" });
    expect((await call(member, "PATCH", `/api/channel-accounts/${str(a.id)}`, { channel: "Changed" })).status).toBe(403);
    expect((await call(member, "DELETE", `/api/channel-accounts/${str(a.id)}`)).status).toBe(403);
    expect((await call(member, "GET", "/api/channel-accounts/audit")).status).toBe(403);
  });

  it("adds an account with its password sealed, and never lists the password or its ciphertext", async () => {
    const a = await add({
      platform: "youtube",
      channel: "Octo Facts",
      email: "Octo@Example.com",
      username: "octofacts",
      phone: "+20 100 123 4567",
      notes: "Recovery on the team phone",
      password: SECRET,
      projectId,
    });
    expect(a).toMatchObject({
      platform: "youtube",
      channel: "Octo Facts",
      email: "octo@example.com",
      username: "octofacts",
      phone: "+20 100 123 4567",
      hasPassword: true,
      project: { id: projectId },
      socialAccount: null,
    });
    expect(a).not.toHaveProperty("password");

    const sealed = await storedPassword(str(a.id));
    expect(sealed).toMatch(/^enc1:/);
    expect(sealed).not.toContain(SECRET);

    for (const cookie of [admin, member]) {
      for (const path of ["/api/channel-accounts", `/api/channel-accounts?project=${projectId}`]) {
        const res = await call(cookie, "GET", path);
        expect(res.status).toBe(200);
        expect(res.text).not.toContain(SECRET);
        expect(res.text).not.toContain("enc1:");
        expect(res.text).not.toMatch(/password_enc|"password"/);
        expect(arr(res.json.accounts).map((x) => obj(x).id)).toContain(a.id);
      }
    }
    // The create answer and the audit log hold no password either.
    expect(JSON.stringify(a)).not.toContain(SECRET);
    expect((await call(admin, "GET", "/api/channel-accounts/audit")).text).not.toMatch(/enc1:|Sup3r/);
  });

  it("lists one project's accounts on its own", async () => {
    const other = str((await seedProject()).id);
    const here = await add({ platform: "tiktok", username: "here", projectId });
    const there = await add({ platform: "tiktok", username: "there", projectId: other });
    const none = await add({ platform: "x", username: "nowhere" });
    const ids = arr((await ok(member, "GET", `/api/channel-accounts?project=${projectId}`)).accounts).map((x) => obj(x).id);
    expect(ids).toContain(here.id);
    expect(ids).not.toContain(there.id);
    expect(ids).not.toContain(none.id);
    expect(none.project).toBeNull();
  });

  it("changes only what is sent, and sets, changes and removes the password with a log row each", async () => {
    const a = await add({ platform: "instagram", channel: "Reels", email: "reels@example.com" });
    expect(a.hasPassword).toBe(false);
    const id = str(a.id);

    const renamed = obj((await ok(admin, "PATCH", `/api/channel-accounts/${id}`, { channel: "Reels HQ", phone: "0100 200 3000" })).account);
    expect(renamed).toMatchObject({ channel: "Reels HQ", email: "reels@example.com", phone: "0100 200 3000", hasPassword: false });
    expect(await auditOf(admin, a.id)).toEqual([]);

    const set = obj((await ok(admin, "PATCH", `/api/channel-accounts/${id}`, { password: "first-pass" })).account);
    expect(set.hasPassword).toBe(true);
    expect(set.passwordChangedAt).toEqual(expect.any(String));
    await ok(admin, "PATCH", `/api/channel-accounts/${id}`, { password: "second-pass" });
    expect((await ok(admin, "POST", `/api/channel-accounts/${id}/reveal`)).password).toBe("second-pass");
    const removed = obj((await ok(admin, "PATCH", `/api/channel-accounts/${id}`, { password: null })).account);
    expect(removed.hasPassword).toBe(false);
    expect(await storedPassword(id)).toBeNull();

    const actions = (await auditOf(admin, a.id)).map((e) => e.action);
    expect(actions).toEqual(["removed", "revealed", "changed", "set"]);
  });

  it("reveals a password only to an admin, and logs who revealed it and when", async () => {
    const a = await add({ platform: "facebook", channel: "Page", password: SECRET, projectId });
    const id = str(a.id);

    const refused = await call(member, "POST", `/api/channel-accounts/${id}/reveal`);
    expect(refused.status).toBe(403);
    expect(refused.text).not.toContain(SECRET);

    const res = await call(admin, "POST", `/api/channel-accounts/${id}/reveal`);
    expect(res.status).toBe(200);
    expect(res.json).toEqual({ password: SECRET });

    const entries = await auditOf(admin, a.id);
    expect(entries.map((e) => e.action)).toEqual(["revealed", "set"]);
    expect(entries[0]).toMatchObject({ user: { name: ADMIN.name }, account: { id, label: "Page", projectId } });
    expect(entries[0].at).toEqual(expect.any(String));
    // The project's own log holds it too.
    const projectLog = arr((await ok(admin, "GET", `/api/channel-accounts/audit?project=${projectId}`)).entries).map((e) => obj(obj(e).account).id);
    expect(projectLog).toContain(id);

    // No password saved: nothing to reveal.
    const bare = await add({ platform: "other", username: "nopass" });
    expect((await call(admin, "POST", `/api/channel-accounts/${str(bare.id)}/reveal`)).status).toBe(404);
  });

  it("refuses to save a password without TOKEN_KEY, but keeps the other fields working", async () => {
    const unkeyed = { ...env, TOKEN_KEY: "" } as Env;
    const refused = await call(admin, "POST", "/api/channel-accounts", { platform: "youtube", channel: "No key", password: "pw" }, unkeyed);
    expect(refused.status).toBe(503);
    expect(refused.json.error).toMatch(/TOKEN_KEY/);
    const saved = await call(admin, "POST", "/api/channel-accounts", { platform: "youtube", channel: "No key" }, unkeyed);
    expect(saved.status).toBe(200);

    const withPassword = await add({ platform: "youtube", channel: "Key gone", password: "pw" });
    const reveal = await call(admin, "POST", `/api/channel-accounts/${str(withPassword.id)}/reveal`, undefined, unkeyed);
    expect(reveal.status).toBe(503);
  });

  it("refuses bad input", async () => {
    const bad = async (body: JsonObject) => (await call(admin, "POST", "/api/channel-accounts", body)).status;
    expect(await bad({ platform: "youtube" })).toBe(400);
    expect(await bad({ platform: "myspace", channel: "x" })).toBe(400);
    expect(await bad({ channel: "x", email: "not-an-email" })).toBe(400);
    expect(await bad({ channel: "x", phone: "call me" })).toBe(400);
    expect(await bad({ channel: "x", password: "p".repeat(501) })).toBe(400);
    expect(await bad({ channel: "x", projectId: "prj_missing" })).toBe(404);
    expect(await bad({ channel: "x", socialAccountId: "sa_missing" })).toBe(404);
    expect((await call(admin, "PATCH", "/api/channel-accounts/cha_missing", { channel: "x" })).status).toBe(404);
  });

  it("links to a connected social account, taking its project", async () => {
    const social = obj(
      (
        await ok(admin, "POST", "/api/social-accounts", {
          projectId,
          platform: "tiktok",
          displayName: "Octo TikTok",
          platformAccountId: "tt-octo-accounts",
        })
      ).account,
    );
    const a = await add({ platform: "tiktok", username: "octo", socialAccountId: str(social.id) });
    expect(a).toMatchObject({ project: { id: projectId }, socialAccount: { id: social.id, displayName: "Octo TikTok" } });
    const list = await ok(member, "GET", `/api/channel-accounts?project=${projectId}`);
    expect(arr(list.channels).map((c) => obj(c).id)).toContain(social.id);

    const other = str((await seedProject()).id);
    expect((await call(admin, "PATCH", `/api/channel-accounts/${str(a.id)}`, { projectId: other })).status).toBe(400);
    const unlinked = obj((await ok(admin, "PATCH", `/api/channel-accounts/${str(a.id)}`, { socialAccountId: null, projectId: other })).account);
    expect(unlinked).toMatchObject({ socialAccount: null, project: { id: other } });
  });

  it("removes an account from the list with its password, keeping the log", async () => {
    const a = await add({ platform: "youtube", channel: "Gone soon", password: "pw" });
    const id = str(a.id);
    await ok(admin, "DELETE", `/api/channel-accounts/${id}`);
    expect(arr((await ok(admin, "GET", "/api/channel-accounts")).accounts).map((x) => obj(x).id)).not.toContain(id);
    expect(await storedPassword(id)).toBeNull();
    expect((await call(admin, "POST", `/api/channel-accounts/${id}/reveal`)).status).toBe(404);
    expect((await call(admin, "DELETE", `/api/channel-accounts/${id}`)).status).toBe(404);
    expect((await auditOf(admin, a.id)).map((e) => e.action)).toEqual(["removed", "set"]);
  });

  it("are offered to no MCP tool, and the activity Claude reads names no credential", async () => {
    const list = await mcpRequest("tools/list");
    const tools = arr(obj(list.result).tools).map(obj);
    expect(tools.length).toBeGreaterThan(10);
    for (const tool of tools) {
      expect(str(tool.name)).not.toMatch(/password|credential|channel_account|login/i);
      expect(Object.keys(obj(obj(tool.inputSchema).properties ?? {})).join(" ")).not.toMatch(/password|credential/i);
    }
    // The only mention of a password in any tool is the warning never to post one.
    const mentions = JSON.stringify(tools).match(/[^."]*password[^."]*/gi) ?? [];
    expect(mentions.every((m) => /never keys or passwords/i.test(m))).toBe(true);

    await add({ platform: "youtube", channel: "Feed check", email: "feed-check@example.com", username: "feedcheck", password: SECRET, projectId });
    const feed = await mcpOk("get_activity", { limit: 50 });
    expect(feed).toContain("Feed check");
    expect(feed).not.toMatch(/feed-check@example\.com|feedcheck|Sup3r|enc1:/);
  });
});
