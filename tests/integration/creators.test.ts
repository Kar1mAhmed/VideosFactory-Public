// Creators: an admin adds one with an email and a password, and the creator sees and changes only
// their own projects, styles, videos and Claude tokens, in the dashboard and through Claude. The
// team's library styles are shared with every creator, read-only; Claude is off until an admin turns it on.
import { beforeAll, describe, expect, it } from "vitest";
import { CREATOR_ROUTES } from "../../src/worker/features/creators";
import { signIn } from "../helpers/auth";
import { linksIn } from "../helpers/files";
import { api, apiOk, arr, cookieFrom, obj, str, type JsonObject, type JsonValue } from "../helpers/http";
import { mcpOk, mcpRaw } from "../helpers/mcp";
import { endpoints } from "../helpers/routes";
import { addExampleFrames, seedProject } from "../helpers/seed";

const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0, 109, 112, 52, 50, 105, 115, 111, 109]);
const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts.", hashtags: ["Shorts"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "Three.", hashtags: ["octopus"] },
};

const CREATOR = { name: "Cara Creator", email: "cara@creators.test", password: "cara-first-password" };

let admin = "";
let creator = "";
let creatorId = "";
let teamProject: JsonObject = {};
/** The team library style the team project was made from (no owner: shared with creators). */
let teamLibrary = "";

async function login(email: string, password: string): Promise<string> {
  const res = await api("POST", "/api/auth/login", { body: { email, password } });
  expect(res.status, res.text).toBe(200);
  return cookieFrom(res.headers);
}

/** One tool call with a given token: the text and whether it failed. */
async function callWith(token: string, name: string, args: JsonObject = {}): Promise<{ text: string; isError: boolean }> {
  const res = await mcpRaw({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }, { token });
  const result = obj(obj(res.body as JsonValue).result);
  const text = arr(result.content)
    .map((c) => str(obj(c).text))
    .join("\n\n");
  return { text, isError: result.isError === true };
}

const ids = (list: JsonValue | undefined) => arr(list).map((x) => str(obj(x).id));

beforeAll(async () => {
  admin = await signIn("admin");
  teamProject = await seedProject();
  teamLibrary = str(obj((await apiOk("GET", `/api/styles/${str(teamProject.styleId)}`, { cookie: admin })).style).originStyleId);
  creatorId = str((await apiOk("POST", "/api/creators", { cookie: admin, body: CREATOR })).id);
  creator = await login(CREATOR.email, CREATOR.password);
});

describe("adding a creator", () => {
  it("is for admins, with a real password", async () => {
    const member = await signIn("member");
    expect((await api("POST", "/api/creators", { cookie: member, body: { ...CREATOR, email: "x@creators.test" } })).status).toBe(403);
    const short = await api("POST", "/api/creators", { cookie: admin, body: { ...CREATOR, email: "y@creators.test", password: "short" } });
    expect(short.status).toBe(400);
    expect((await api("POST", "/api/creators", { cookie: admin, body: CREATOR })).status).toBe(409);
  });

  it("signs the creator in as a creator, listed on the team page as one", async () => {
    const state = await apiOk("GET", "/api/auth/state", { cookie: creator });
    expect(obj(state.user)).toMatchObject({ email: CREATOR.email, role: "member", kind: "creator", claudeAccess: false });
    const team = arr((await apiOk("GET", "/api/users", { cookie: admin })).users).map(obj);
    expect(team.find((u) => u.id === creatorId)).toMatchObject({ kind: "creator" });
    expect(team.find((u) => u.email === "admin@videos.test")).toMatchObject({ kind: "team", claudeAccess: true });
  });

  it("cannot be made an admin", async () => {
    const res = await api("PATCH", `/api/users/${creatorId}`, { cookie: admin, body: { role: "admin" } });
    expect(res.status).toBe(400);
  });
});

describe("what a creator reaches", () => {
  it("is refused the team's pages", async () => {
    for (const path of ["/api/users", "/api/keys", "/api/ideas", "/api/analytics", "/api/activity", "/api/tasks"]) {
      expect((await api("GET", path, { cookie: creator })).status, path).toBe(403);
    }
    expect((await api("PUT", "/api/claude/instructions", { cookie: creator, body: { instructions: "x" } })).status).toBe(403);
  });

  it("is refused the team's channel logins and their passwords", async () => {
    for (const path of ["/api/channel-accounts", "/api/channel-accounts/audit"]) {
      expect((await api("GET", path, { cookie: creator })).status, path).toBe(403);
    }
    expect((await api("POST", "/api/channel-accounts/cha_x/reveal", { cookie: creator })).status).toBe(403);
  });

  it("sees their own styles and the team's, and changes only their own", async () => {
    const own = str((await apiOk("POST", "/api/styles", { cookie: creator, body: { name: "Cara's look", summary: "Mine" } })).id);
    await addExampleFrames(own); // a project may pick a style only once it has its example frames
    const listed = arr((await apiOk("GET", "/api/styles", { cookie: creator })).styles).map(obj);
    expect(listed.map((x) => str(x.id))).toEqual(expect.arrayContaining([own, teamLibrary]));
    expect(listed.find((x) => x.id === own)?.ownerId).toBe(creatorId);
    expect(listed.find((x) => x.id === teamLibrary)?.ownerId).toBeNull();

    // The team's style: read it and copy it, but never change, restore, publish or remove it.
    expect(obj((await apiOk("GET", `/api/styles/${teamLibrary}`, { cookie: creator })).style).ownerId).toBeNull();
    const detail = await apiOk("GET", `/api/styles/${teamLibrary}`, { cookie: admin });
    expect((await api("PUT", `/api/styles/${teamLibrary}`, { cookie: creator, body: { package: detail.package, note: "Mine now" } })).status).toBe(404);
    expect((await api("POST", `/api/styles/${teamLibrary}/restore`, { cookie: creator, body: { version: 1 } })).status).toBe(404);
    expect((await api("DELETE", `/api/styles/${teamLibrary}`, { cookie: creator })).status).toBe(404);
    const copy = str((await apiOk("POST", "/api/styles", { cookie: creator, body: { name: "Cara's copy", fromStyleId: teamLibrary } })).id);
    expect(
      arr((await apiOk("GET", "/api/styles", { cookie: creator })).styles)
        .map(obj)
        .find((x) => x.id === copy)?.ownerId,
    ).toBe(creatorId);

    // A team project's private copy of a style stays the team's.
    expect((await api("GET", `/api/styles/${str(teamProject.styleId)}`, { cookie: creator })).status).toBe(404);

    const project = obj((await apiOk("POST", "/api/projects", { cookie: creator, body: { name: "Cara's channel", styleId: own } })).project);
    expect(project.ownerId ?? project.owner_id).toBe(creatorId);
    expect(ids((await apiOk("GET", "/api/projects", { cookie: creator })).projects)).toEqual([str(project.id)]);
    // The team still sees it.
    expect(ids((await apiOk("GET", "/api/projects", { cookie: admin })).projects)).toContain(str(project.id));
  });

  it("starts a project from a team style, and the copy is theirs to change", async () => {
    const project = obj((await apiOk("POST", "/api/projects", { cookie: creator, body: { name: "Cara on the team look", styleId: teamLibrary } })).project);
    expect(project.ownerId ?? project.owner_id).toBe(creatorId);
    const copyId = str(project.styleId);
    const copy = await apiOk("GET", `/api/styles/${copyId}`, { cookie: creator });
    await apiOk("PUT", `/api/styles/${copyId}`, { cookie: creator, body: { package: copy.package, note: "My take" } });
    await apiOk("DELETE", `/api/projects/${str(project.id)}`, { cookie: creator });
  });

  it("never sees another creator's styles", async () => {
    await apiOk("POST", "/api/creators", { cookie: admin, body: { name: "Other Creator", email: "other@creators.test", password: "other-first-password" } });
    const other = await login("other@creators.test", "other-first-password");
    const theirs = str((await apiOk("POST", "/api/styles", { cookie: other, body: { name: "Other's look" } })).id);
    await addExampleFrames(theirs);
    expect(ids((await apiOk("GET", "/api/styles", { cookie: creator })).styles)).not.toContain(theirs);
    expect((await api("GET", `/api/styles/${theirs}`, { cookie: creator })).status).toBe(404);
    expect((await api("POST", "/api/projects", { cookie: creator, body: { name: "Nope", styleId: theirs } })).status).toBe(404);
  });

  it("cannot read or change the team's projects, or give theirs away", async () => {
    const teamId = str(teamProject.id);
    expect((await api("GET", `/api/projects/${teamId}`, { cookie: creator })).status).toBe(404);
    expect((await api("PATCH", `/api/projects/${teamId}`, { cookie: creator, body: { name: "Mine now" } })).status).toBe(404);
    expect((await api("GET", `/api/videos?project=${teamId}`, { cookie: creator })).status).toBe(404);
    expect((await api("GET", "/api/social-accounts/google/connect", { cookie: creator })).status).toBe(400);

    const mine = str(ids((await apiOk("GET", "/api/projects", { cookie: creator })).projects)[0]);
    const adminId = str(obj((await apiOk("GET", "/api/auth/state", { cookie: admin })).user).id);
    await apiOk("PATCH", `/api/projects/${mine}`, { cookie: creator, body: { ownerId: adminId, description: "Still mine" } });
    expect(ids((await apiOk("GET", "/api/projects", { cookie: creator })).projects)).toEqual([mine]);
  });
});

describe("Claude for a creator", () => {
  it("is off until an admin turns it on", async () => {
    expect((await api("GET", "/api/claude", { cookie: creator })).status).toBe(403);
    expect((await api("POST", "/api/claude/tokens", { cookie: creator, body: { name: "Too early" } })).status).toBe(403);

    const member = await signIn("member");
    expect((await api("PUT", `/api/users/${creatorId}/claude-access`, { cookie: member, body: { on: true } })).status).toBe(403);
    const memberId = str(obj((await apiOk("GET", "/api/auth/state", { cookie: member })).user).id);
    expect((await api("PUT", `/api/users/${memberId}/claude-access`, { cookie: admin, body: { on: false } })).status).toBe(400);
    expect((await api("PUT", `/api/users/${creatorId}/claude-access`, { cookie: admin, body: { on: "yes" } })).status).toBe(400);

    await apiOk("PUT", `/api/users/${creatorId}/claude-access`, { cookie: admin, body: { on: true } });
    expect(obj((await apiOk("GET", "/api/auth/state", { cookie: creator })).user).claudeAccess).toBe(true);
    expect(
      arr((await apiOk("GET", "/api/users", { cookie: admin })).users)
        .map(obj)
        .find((u) => u.id === creatorId)?.claudeAccess,
    ).toBe(true);
    await apiOk("GET", "/api/claude", { cookie: creator });
  });
});

describe("a creator's Claude token", () => {
  let token = "";
  let mine = "";

  beforeAll(async () => {
    token = str((await apiOk("POST", "/api/claude/tokens", { cookie: creator, body: { name: "Cara's Claude" } })).token);
    mine = str(ids((await apiOk("GET", "/api/projects", { cookie: creator })).projects)[0]);
  });

  it("is the only token the creator sees, and team tokens cannot be revoked by them", async () => {
    const teamToken = str((await apiOk("POST", "/api/claude/tokens", { cookie: admin, body: { name: "Team session" } })).id);
    const listed = arr((await apiOk("GET", "/api/claude", { cookie: creator })).tokens).map((t) => str(obj(t).name));
    expect(listed).toEqual(["Cara's Claude"]);
    expect((await api("DELETE", `/api/claude/tokens/${teamToken}`, { cookie: creator })).status).toBe(404);
  });

  it("lists only the creator's tools and work", async () => {
    const list = await mcpRaw({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { token });
    const names = arr(obj(obj(list.body as JsonValue).result).tools).map((t) => str(obj(t).name));
    expect(names).toContain("add_video");
    expect(names).not.toContain("get_api_key");
    expect(names).not.toContain("list_team");

    const projects = await callWith(token, "list_projects");
    expect(projects.text).toContain(mine);
    expect(projects.text).not.toContain(str(teamProject.id));
    expect((await callWith(token, "get_started")).text).not.toContain(str(teamProject.id));
  });

  it("makes videos in the creator's projects only", async () => {
    const made = await callWith(token, "add_video", { project: mine, title: "Cara's first", status: "draft" });
    expect(made.isError, made.text).toBe(false);
    const video = /\bvid_[a-z0-9]{14}\b/.exec(made.text)?.[0] ?? "";
    expect(ids((await apiOk("GET", "/api/videos", { cookie: creator })).videos)).toEqual([video]);

    expect((await callWith(token, "add_video", { project: str(teamProject.id), title: "Not here", status: "draft" })).isError).toBe(true);
    expect((await callWith(token, "list_videos", {})).isError).toBe(true);
    expect((await callWith(token, "get_api_key", { provider: "elevenlabs" })).isError).toBe(true);

    // A team video is out of reach, in the dashboard and through Claude.
    const teamVideo = await mcpOk("add_video", { project: str(teamProject.id), title: "Team's", status: "draft" });
    const teamVideoId = /\bvid_[a-z0-9]{14}\b/.exec(teamVideo)?.[0] ?? "";
    expect((await callWith(token, "get_video", { video: teamVideoId })).isError).toBe(true);
    expect((await api("GET", `/api/videos/${teamVideoId}`, { cookie: creator })).status).toBe(404);
    expect(ids((await apiOk("GET", "/api/videos", { cookie: creator })).videos)).toEqual([video]);
  });

  it("posts only to the channels of the video's own project", async () => {
    const teamAccount = str(
      obj(
        (
          await apiOk("POST", "/api/social-accounts", {
            cookie: admin,
            body: { projectId: str(teamProject.id), platform: "youtube", displayName: "Team channel", platformAccountId: "yt-team" },
          })
        ).account,
      ).id,
    );
    await apiOk("POST", `/api/social-accounts/${teamAccount}/tokens`, { cookie: admin, body: { accessToken: "yt-access", expiresInSeconds: 3600 } });
    // A finished video of theirs: captions, a file, approved by a person (the creator).
    const made = await callWith(token, "add_video", { project: mine, title: "Ready to post", status: "draft", captions: CAPTIONS });
    const video = /\bvid_[a-z0-9]{14}\b/.exec(made.text)?.[0] ?? "";
    expect((await api("PUT", linksIn(made.text)[0], { body: MP4, headers: { "content-type": "video/mp4" } })).status).toBe(200);
    await apiOk("PATCH", `/api/videos/${video}`, { cookie: creator, body: { status: "approved" } });

    const post = await api("POST", "/api/publications", {
      cookie: creator,
      body: { videoId: video, platforms: [{ platform: "youtube", accountId: teamAccount }] },
    });
    expect(post.status).toBe(404);
    const scheduled = await callWith(token, "schedule_video", { video, slots: [{ channel: teamAccount, scheduled_for: "now" }], approved_by_person: "Cara" });
    expect(scheduled.isError).toBe(true);
    expect(scheduled.text).toContain("No connected channel");
    // Nor can they see or touch the team's channel directly.
    expect(arr((await apiOk("GET", "/api/social-accounts", { cookie: creator })).accounts)).toEqual([]);
    expect((await api("DELETE", `/api/social-accounts/${teamAccount}`, { cookie: creator })).status).toBe(404);
  });

  it("stops working while Claude is off for the creator, and works again when it is back on", async () => {
    const list = () => mcpRaw({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { token });
    await apiOk("PUT", `/api/users/${creatorId}/claude-access`, { cookie: admin, body: { on: false } });
    expect((await list()).status).toBe(401);
    expect((await api("GET", "/api/claude", { cookie: creator })).status).toBe(403);
    await apiOk("PUT", `/api/users/${creatorId}/claude-access`, { cookie: admin, body: { on: true } });
    expect((await list()).status).toBe(200);
  });

  it("uses the team's styles but cannot change them", async () => {
    expect((await callWith(token, "list_styles")).text).toContain(teamLibrary);
    expect((await callWith(token, "get_style", { style: teamLibrary })).isError).toBe(false);
    expect((await callWith(token, "update_style", { style: teamLibrary, note: "Mine", patch: { summary: "Mine" } })).isError).toBe(true);
    expect((await callWith(token, "get_style_upload_link", { style: teamLibrary })).isError).toBe(true);
  });

  it("stops working when the creator is deactivated", async () => {
    await apiOk("PATCH", `/api/users/${creatorId}`, { cookie: admin, body: { isActive: false } });
    expect((await mcpRaw({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { token })).status).toBe(401);
    await apiOk("PATCH", `/api/users/${creatorId}`, { cookie: admin, body: { isActive: true } });
    creator = await login(CREATOR.email, CREATOR.password);
  });
});

describe("a creator's password", () => {
  it("is set by an admin, which signs the creator out", async () => {
    await apiOk("POST", `/api/users/${creatorId}/password`, { cookie: admin, body: { password: "cara-second-password" } });
    expect((await apiOk("GET", "/api/auth/state", { cookie: creator })).user).toBeNull();
    expect((await api("POST", "/api/auth/login", { body: { email: CREATOR.email, password: CREATOR.password } })).status).toBe(401);
    creator = await login(CREATOR.email, "cara-second-password");
    // A team member's password stays theirs to choose.
    const adminId = str(obj((await apiOk("GET", "/api/auth/state", { cookie: admin })).user).id);
    expect((await api("POST", `/api/users/${adminId}/password`, { cookie: admin, body: { password: "whatever-long-1" } })).status).toBe(400);
  });
});

describe("the creator route list", () => {
  it("names only routes that exist", () => {
    const known = new Set(endpoints().map((e) => `${e.method} ${e.path}`));
    for (const r of CREATOR_ROUTES) expect(known.has(`${r.method} /api${r.path}`), `${r.method} ${r.path}`).toBe(true);
  });
});
