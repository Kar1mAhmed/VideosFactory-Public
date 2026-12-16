// Profile photos: everyone sets, replaces and removes their own; an admin can do it for anyone.
// The photo shows on the session, the Team list and the "Made" columns (through a token's owner).
import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN, signIn } from "../helpers/auth";
import { pngBytes } from "../helpers/files";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { mcpOk, mcpToken } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

let admin = "";
let member = "";
let adminId = "";
let memberId = "";

const PNG = { "content-type": "image/png" };
const me = async (cookie: string) => obj((await apiOk("GET", "/api/auth/state", { cookie })).user);
const person = async (id: string): Promise<JsonObject> => obj(arr((await apiOk("GET", "/api/users", { cookie: admin })).users).find((u) => obj(u).id === id));

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  adminId = str((await me(admin)).id);
  memberId = str((await me(member)).id);
});

describe("profile photos", () => {
  it("needs a sign-in to read or change one", async () => {
    expect((await api("POST", `/api/users/${memberId}/avatar`, { body: pngBytes(), headers: PNG })).status).toBe(401);
    expect((await api("GET", `/api/users/${memberId}/avatar`)).status).toBe(401);
    expect((await api("DELETE", `/api/users/${memberId}/avatar`)).status).toBe(401);
  });

  it("starts with no photo, so the initials show", async () => {
    expect((await me(member)).avatarUrl).toBeNull();
    expect((await person(memberId)).avatarUrl).toBeNull();
    const missing = await api("GET", `/api/users/${memberId}/avatar`, { cookie: member });
    expect(missing.status).toBe(404);
    expect(missing.json).toEqual({ error: "This person has no photo." });
  });

  it("lets a member set their own photo, then shows and serves it", async () => {
    const set = await apiOk("POST", `/api/users/${memberId}/avatar`, { cookie: member, body: pngBytes(), headers: PNG });
    expect(set).toEqual({ ok: true, avatarUrl: expect.stringMatching(new RegExp(`^/api/users/${memberId}/avatar\\?v=[0-9a-f]{12}$`)) });
    expect((await me(member)).avatarUrl).toBe(set.avatarUrl);
    expect((await person(memberId)).avatarUrl).toBe(set.avatarUrl);
    const file = await api("GET", str(set.avatarUrl), { cookie: admin });
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(file.headers.get("content-security-policy")).toContain("sandbox");
    expect(file.bytes).toEqual(pngBytes());
  });

  it("refuses a member changing someone else's photo", async () => {
    const res = await api("POST", `/api/users/${adminId}/avatar`, { cookie: member, body: pngBytes(), headers: PNG });
    expect(res.status).toBe(403);
    expect(res.json).toEqual({ error: "You can change only your own photo. Ask an admin to change someone else's." });
    expect((await api("DELETE", `/api/users/${adminId}/avatar`, { cookie: member })).status).toBe(403);
  });

  it("refuses SVG, an empty file and an unknown person", async () => {
    const svg = await api("POST", `/api/users/${memberId}/avatar`, { cookie: member, body: "<svg/>", headers: { "content-type": "image/svg+xml" } });
    expect(svg.status).toBe(415);
    expect(svg.json).toEqual({ error: "Upload a JPG, PNG, WebP or GIF picture." });
    const empty = await api("POST", `/api/users/${memberId}/avatar`, { cookie: member, body: new Uint8Array(), headers: PNG });
    expect(empty.status).toBe(400);
    const nobody = await api("POST", "/api/users/usr_nobody/avatar", { cookie: admin, body: pngBytes(), headers: PNG });
    expect(nobody.status).toBe(404);
  });

  it("lets an admin replace and remove another person's photo, deleting the old picture", async () => {
    const before = str((await person(memberId)).avatarUrl);
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0, 0, 0, 0x3b]);
    const replaced = await apiOk("POST", `/api/users/${memberId}/avatar`, { cookie: admin, body: gif, headers: { "content-type": "image/gif" } });
    expect(replaced.avatarUrl).not.toBe(before);
    const file = await api("GET", str(replaced.avatarUrl), { cookie: member });
    expect(file.headers.get("content-type")).toBe("image/gif");
    expect(await apiOk("DELETE", `/api/users/${memberId}/avatar`, { cookie: admin })).toEqual({ ok: true, avatarUrl: null });
    expect((await me(member)).avatarUrl).toBeNull();
    expect((await api("GET", `/api/users/${memberId}/avatar`, { cookie: member })).status).toBe(404);
    // Removing again is fine.
    expect(await apiOk("DELETE", `/api/users/${memberId}/avatar`, { cookie: member })).toEqual({ ok: true, avatarUrl: null });
  });

  it("shows the photo of the person a Claude token works for in the Made column", async () => {
    const photo = await apiOk("POST", `/api/users/${adminId}/avatar`, { cookie: admin, body: pngBytes(), headers: PNG });
    await mcpToken();
    const tokens = arr((await apiOk("GET", "/api/claude", { cookie: admin })).tokens);
    const tokenId = str(obj(tokens[0]).id);
    const project = await seedProject({ name: "Photo project" });
    await mcpOk("add_voiceover", { project: str(project.id), title: "Before an owner", script: "Hello.", voice_id: "v", voice_name: "N", model: "m" });
    await apiOk("PATCH", `/api/claude/tokens/${tokenId}`, { cookie: admin, body: { ownerId: adminId } });
    await mcpOk("add_voiceover", { project: str(project.id), title: "With an owner", script: "Hello.", voice_id: "v", voice_name: "N", model: "m" });
    const list = arr((await apiOk("GET", `/api/voiceovers?project=${str(project.id)}`, { cookie: member })).voiceovers).map(obj);
    const byTitle = (t: string) => list.find((v) => v.title === t) ?? {};
    expect(byTitle("With an owner")).toMatchObject({ createdByName: ADMIN.name, createdByAvatarUrl: photo.avatarUrl });
    expect(byTitle("Before an owner")).toMatchObject({ createdByName: ADMIN.name, createdByAvatarUrl: photo.avatarUrl });
  });
});
