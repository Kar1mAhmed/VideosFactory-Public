// Settings (service keys, Claude instructions and tokens), the team as Claude sees it, and the activity feed.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { blockedRequests } from "../helpers/fetch-mock";
import { ORIGIN, api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";
import { shapeOf, stable, stableText } from "../helpers/stable";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

describe("service keys", () => {
  it("lists the services any member can see, without key values", async () => {
    const keys = await apiOk("GET", "/api/keys", { cookie: member });
    expect(stable(keys.providers)).toMatchInlineSnapshot(`
      [
        {
          "format": "",
          "hasServerSecret": false,
          "id": "elevenlabs",
          "label": "ElevenLabs",
          "serverOnly": false,
          "use": "Voiceovers, voice search and sound effects",
        },
        {
          "format": "client_id|client_secret|refresh_token, as written by \`soundlib drive-auth\` to gdrive-key.txt",
          "hasServerSecret": false,
          "id": "gdrive",
          "label": "Google Drive",
          "serverOnly": true,
          "use": "Sound library files kept in Google Drive. The server streams them; Claude never sees this key",
        },
        {
          "format": "https://<workspace>--vf-tts-web.<region>.modal.run#<token id>.<token secret>, as printed by services/tts/deploy.py",
          "hasServerSecret": false,
          "id": "modal",
          "label": "Modal (voice models)",
          "serverOnly": true,
          "use": "English and German voiceovers on the local voice models. Add one key per Modal account; each job picks one at random. Claude never sees these keys",
        },
      ]
    `);
  });

  it("adds a key (first one is the default), refuses a duplicate name, edits and removes it", async () => {
    const created = obj(
      (
        await apiOk("POST", "/api/keys", {
          cookie: admin,
          body: { provider: "elevenlabs", name: "Main account", value: "sk_test_0123456789abcdef0123456789abcdef" },
        })
      ).key,
    );
    expect(stable(created)).toMatchInlineSnapshot(`
      {
        "createdAt": "<time>",
        "createdByName": "Ada Admin",
        "credit": {
          "assumed": false,
          "checkedAt": null,
          "error": "",
          "flag": null,
          "left": null,
          "level": "unknown",
          "plan": "",
          "quota": null,
          "renewsAt": null,
          "resetsAt": null,
          "runsOutAt": null,
          "stale": false,
          "summary": "Not checked yet",
          "unit": "credits",
          "used": null,
        },
        "hint": "…cdef",
        "id": "<key-id>",
        "isDefault": true,
        "name": "Main account",
        "notes": "",
        "projects": [],
        "provider": "elevenlabs",
        "providerLabel": "ElevenLabs",
        "updatedAt": "<time>",
      }
    `);
    const dup = await api("POST", "/api/keys", { cookie: admin, body: { provider: "elevenlabs", name: "main account", value: "sk_test_x" } });
    expect(dup.status).toBe(409);
    // The article follows the provider name ("an ElevenLabs", "a Google Drive").
    expect(dup.json).toEqual({ error: 'There is already an ElevenLabs key called "main account".' });
    expect((await api("POST", "/api/keys", { cookie: admin, body: { provider: "openai", name: "x", value: "y" } })).json).toEqual({
      error: "Pick a service: elevenlabs, gdrive, modal.",
    });
    // A name every object inherits is not a service either.
    for (const provider of ["toString", "constructor"]) {
      const inherited = await api("POST", "/api/keys", { cookie: admin, body: { provider, name: "x", value: "sk_test_0123456789" } });
      expect(inherited.status).toBe(400);
      expect(inherited.json).toEqual({ error: "Pick a service: elevenlabs, gdrive, modal." });
    }

    const second = obj(
      (await apiOk("POST", "/api/keys", { cookie: admin, body: { provider: "elevenlabs", name: "Backup", value: "sk_test_fedcba9876543210fedcba9876543210" } }))
        .key,
    );
    expect(second.isDefault).toBe(false);
    const edited = obj((await apiOk("PATCH", `/api/keys/${str(second.id)}`, { cookie: admin, body: { isDefault: true, notes: "Use this one" } })).key);
    expect(edited).toMatchObject({ isDefault: true, notes: "Use this one" });
    const list = arr((await apiOk("GET", "/api/keys", { cookie: member })).keys);
    expect(JSON.stringify(list)).not.toContain("sk_test_");

    expect(stableText(await mcpOk("list_api_keys"))).toMatchInlineSnapshot(`
      "## ElevenLabs (\`elevenlabs\`)

      - **Backup** (\`<key-id>\`, ends …3210), default: used by no project. Use this one. Not checked yet
      - **Main account** (\`<key-id>\`, ends …cdef): used by no project. Not checked yet"
    `);
    const project = await seedProject({ name: "Keyed project" });
    expect(stableText(await mcpOk("get_api_key", { project: str(project.id) }))).toMatchInlineSnapshot(`
      "ElevenLabs key **Backup** (the default key for Keyed project):

      \`\`\`
      sk_test_fedcba9876543210fedcba9876543210
      \`\`\`

      Send it as the \`xi-api-key\` header. Keep it out of files, commits and anything you show the person.

      Credit: Check failed: Could not reach ElevenLabs."
    `);

    expect(await apiOk("DELETE", `/api/keys/${str(second.id)}`, { cookie: admin })).toEqual({ ok: true });
    expect(arr((await apiOk("GET", "/api/keys", { cookie: member })).keys).some((k) => obj(k).id === second.id)).toBe(false);
  });

  it("refuses voice search with a key that does not exist, without calling ElevenLabs", async () => {
    const voices = await api("GET", "/api/voices?key=key_doesnotexist00", { cookie: member });
    expect(voices.status).toBe(404);
    expect(blockedRequests()).toEqual([]);
  });
});

describe("Claude connection", () => {
  it("shows the MCP address, the instructions and the tokens, and saves edited instructions", async () => {
    const before = await apiOk("GET", "/api/claude", { cookie: member });
    expect(before.mcpUrl).toBe(`${ORIGIN}/mcp`);
    expect(before.instructions).toBe(before.defaultInstructions);
    expect(await apiOk("PUT", "/api/claude/instructions", { cookie: member, body: { instructions: "# Our rules\n\nBe kind." } })).toEqual({ ok: true });
    expect((await apiOk("GET", "/api/claude", { cookie: member })).instructions).toBe("# Our rules\n\nBe kind.");
    expect((await mcpOk("get_started")).startsWith("# Our rules\n\nBe kind.")).toBe(true);
    expect((await api("PUT", "/api/claude/instructions", { cookie: member, body: { instructions: " " } })).json).toEqual({
      error: "The instructions cannot be empty.",
    });
  });

  it("creates a token shown once, lists it by prefix, and revokes it", async () => {
    const created = await apiOk("POST", "/api/claude/tokens", { cookie: admin, body: { name: "Laptop" } });
    expect(stable(created)).toEqual({ id: "<tok-id>", token: "<token>" });
    const tokens = arr((await apiOk("GET", "/api/claude", { cookie: member })).tokens);
    const listed = obj(tokens.find((t) => obj(t).id === created.id));
    expect(stable(listed)).toMatchInlineSnapshot(`
      {
        "created_at": "<time>",
        "id": "<tok-id>",
        "last_used_at": null,
        "name": "Laptop",
        "owner_id": null,
        "owner_name": null,
        "prefix": "vf_<prefix>",
      }
    `);
    expect(str(created.token).startsWith(str(listed.prefix))).toBe(true);
    expect((await api("POST", "/api/claude/tokens", { cookie: admin, body: { name: "" } })).json).toEqual({
      error: "Name the token so you can tell it apart later.",
    });
    expect(await apiOk("DELETE", `/api/claude/tokens/${str(created.id)}`, { cookie: admin })).toEqual({ ok: true });
    expect(arr((await apiOk("GET", "/api/claude", { cookie: member })).tokens).some((t) => obj(t).id === created.id)).toBe(false);
  });
});

describe("team and activity", () => {
  it("list_team shows the people to Claude", async () => {
    expect(stableText(await mcpOk("list_team"))).toMatchInlineSnapshot(`
      "- **Ada Admin** (\`<usr-id>\`), admin
      - **Max Member** (\`<usr-id>\`), member"
    `);
  });

  it("records what people and Claude do, newest first, per project too", async () => {
    const project = await seedProject({ name: "Active project" });
    await mcpOk("log_activity", { summary: "Wrote two scripts", project: str(project.id) });
    const all = arr((await apiOk("GET", "/api/activity", { cookie: member })).activity);
    expect(shapeOf(all[0])).toMatchInlineSnapshot(`
      {
        "action": "string",
        "actor_kind": "string",
        "actor_name": "string",
        "created_at": "string",
        "entity_id": "string",
        "entity_type": "string",
        "id": "string",
        "project_id": "string",
        "summary": "string",
      }
    `);
    const forProject = arr((await apiOk("GET", `/api/activity?project=${str(project.id)}`, { cookie: member })).activity);
    expect(forProject.map((a) => obj(a).summary)).toEqual(["Wrote two scripts", "Created project Active project"]);
    expect(stableText(await mcpOk("get_activity", { project: str(project.id) }))).toMatchInlineSnapshot(`
      "- <time> UTC, Claude (Test session): Wrote two scripts
      - <time> UTC, Ada Admin: Created project Active project"
    `);
  });
});

describe("starter library", () => {
  it("installs the starter styles and skills one per call until done (admins only)", async () => {
    const first = await apiOk("POST", "/api/admin/seed", { cookie: admin });
    expect(first).toMatchObject({ done: false, installed: expect.any(String), remaining: expect.any(Number), total: expect.any(Number) });
    let last: JsonObject = first;
    for (let i = 0; i < 100 && last.done !== true; i++) last = await apiOk("POST", "/api/admin/seed", { cookie: admin });
    expect(last).toMatchObject({ done: true, remaining: 0 });
    expect(await apiOk("POST", "/api/admin/seed", { cookie: admin })).toEqual({ done: true, installed: null, remaining: 0, total: first.total });
    const skills = arr((await apiOk("GET", "/api/skills", { cookie: member })).skills);
    expect(skills.length).toBeGreaterThan(0);
  });
});

describe("misc", () => {
  it("reports health", async () => {
    expect(await apiOk("GET", "/api/health")).toEqual({ ok: true, d1: true, r2: true });
  });

  it("answers an unknown /api path with 404 once signed in, 401 before", async () => {
    expect((await api("GET", "/api/nope")).status).toBe(401);
    const res = await api("GET", "/api/nope", { cookie: member });
    expect(res.status).toBe(404);
    expect(res.json).toEqual({ error: "No such endpoint." });
  });

  it("stores an uploaded asset by content hash and serves it", async () => {
    const png = Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="), (c) =>
      c.charCodeAt(0),
    );
    const stored = await apiOk("POST", "/api/assets", { cookie: member, body: png, headers: { "content-type": "image/png", "x-filename": "dot.png" } });
    expect(stable(stored)).toEqual({ key: "assets/<sha256>.png", contentType: "image/png", size: png.byteLength });
    const file = await api("GET", `/api/${str(stored.key)}`, { cookie: member });
    expect(file.status).toBe(200);
    expect(file.headers.get("content-security-policy")).toBe("default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
    expect((await api("GET", "/api/assets/not-a-hash.png", { cookie: member })).status).toBe(404);
    expect((await api("POST", "/api/assets", { cookie: member, body: "x", headers: { "content-type": "text/plain" } })).status).toBe(415);
  });

  it("serves the dashboard for any other path", async () => {
    const page = await api("GET", "/projects/anything");
    expect(page.status).toBe(200);
    expect(page.text).toContain("dashboard (test fixture)");
  });
});
