// Publishing and analytics, as far as they go without an outside service: accounts recorded by
// hand, connect links, queued publications, the platform checks, and the stats reports.
// Not covered here (they would call YouTube, Meta or TikTok): the OAuth callbacks with a real
// code, POST /api/publications/:id/publish, and a stats refresh for a connected account.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { blockedRequests } from "../helpers/fetch-mock";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { idsIn, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";
import { shapeOf, stable, stableText } from "../helpers/stable";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

async function addAccount(projectId: string, platform: string, name: string): Promise<JsonObject> {
  return obj(
    (await apiOk("POST", "/api/social-accounts", { cookie: admin, body: { projectId, platform, displayName: name, platformAccountId: `${platform}-${name}` } }))
      .account,
  );
}

describe("social accounts", () => {
  it("records an account by hand, lists it per project, moves it and disconnects it (admins only)", async () => {
    const project = await seedProject({ name: "Channel project" });
    const other = await seedProject({ name: "Other channel" });
    const account = await addAccount(str(project.id), "youtube", "Octo Channel");
    expect(stable(account)).toMatchInlineSnapshot(`
      {
        "canRefresh": false,
        "connectedAt": null,
        "connectedBy": "Ada Admin",
        "createdAt": "<time>",
        "displayName": "Octo Channel",
        "errorMessage": "",
        "id": "<soc-id>",
        "platform": "youtube",
        "platformAccountId": "youtube-Octo Channel",
        "projectId": "<prj-id>",
        "projectName": "Channel project",
        "scope": "",
        "status": "pending",
        "tokenExpiresAt": null,
        "updatedAt": "<time>",
      }
    `);
    expect((await api("POST", "/api/social-accounts", { cookie: admin, body: { projectId: str(project.id), platform: "myspace" } })).json).toEqual({
      error: "Platform must be youtube, tiktok, instagram or facebook.",
    });
    expect((await api("POST", "/api/social-accounts", { cookie: member, body: { projectId: str(project.id), platform: "youtube" } })).status).toBe(403);

    const listed = await apiOk("GET", `/api/social-accounts?project=${str(project.id)}`, { cookie: member });
    expect(stable({ ...listed, accounts: arr(listed.accounts).length })).toMatchInlineSnapshot(`
      {
        "accounts": 1,
        "googleReady": false,
        "oauthReady": {
          "facebook": false,
          "instagram": false,
          "tiktok": false,
        },
      }
    `);

    const moved = obj((await apiOk("PATCH", `/api/social-accounts/${str(account.id)}`, { cookie: admin, body: { projectId: str(other.id) } })).account);
    expect(moved.projectId).toBe(other.id);
    expect(await apiOk("DELETE", `/api/social-accounts/${str(account.id)}`, { cookie: admin })).toEqual({ ok: true });
  });

  it("stores tokens for an account without returning them", async () => {
    const project = await seedProject();
    const account = await addAccount(str(project.id), "tiktok", "Octo TikTok");
    const stored = obj(
      (
        await apiOk("POST", `/api/social-accounts/${str(account.id)}/tokens`, {
          cookie: admin,
          body: { accessToken: "test-access-token", expiresInSeconds: 3600 },
        })
      ).account,
    );
    expect(JSON.stringify(stored)).not.toContain("test-access-token");
    expect((await api("POST", `/api/social-accounts/${str(account.id)}/tokens`, { cookie: admin, body: {} })).json).toEqual({ error: "Provide accessToken." });
  });

  it("refuses to start Google sign-in while it is not set up", async () => {
    const project = await seedProject();
    const res = await api("GET", `/api/social-accounts/google/connect?project=${str(project.id)}`, { cookie: admin });
    expect({ status: res.status, location: res.headers.get("location"), body: res.json }).toMatchInlineSnapshot(`
      {
        "body": {
          "error": "Google sign-in is not set up. Set the GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET secrets on the Worker.",
        },
        "location": null,
        "status": 400,
      }
    `);
    const unknown = await api("GET", `/api/social-accounts/myspace/connect?project=${str(project.id)}`, { cookie: admin });
    expect(unknown.json).toEqual({ error: "Unknown platform." });
    expect(blockedRequests()).toEqual([]);
  });
});

describe("connect links", () => {
  it("creates a link shown once, opens its public page, and revokes it", async () => {
    const project = await seedProject({ name: "Linked project" });
    const created = await apiOk("POST", "/api/connect-links", { cookie: admin, body: { projectId: str(project.id), label: "For Sam" } });
    expect(stable(created)).toMatchInlineSnapshot(`
      {
        "link": {
          "active": true,
          "createdAt": "<time>",
          "createdBy": "Ada Admin",
          "expiresAt": "<time>",
          "id": "<inv-id>",
          "label": "For Sam",
          "lastUsedAt": null,
          "platform": "youtube",
          "projectId": "<prj-id>",
          "projectName": "Linked project",
          "revokedAt": null,
          "useCount": 0,
        },
        "url": "https://videos.test/connect/<link>",
      }
    `);
    const token = str(created.url).split("/").pop() ?? "";

    const page = await api("GET", `/connect/${token}`);
    expect(page.status).toBe(200);
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(page.text).toContain("Linked project");

    const start = await api("GET", `/api/connect/${token}/start`);
    expect(start.status).toBe(302);
    expect(start.headers.get("location")).toBe(
      `/connect/${token}?oauth_error=${encodeURIComponent("Google sign-in is not set up on our side yet. Tell the person who sent you the link.")}`,
    );

    const links = arr((await apiOk("GET", `/api/connect-links?project=${str(project.id)}`, { cookie: admin })).links);
    expect(links).toHaveLength(1);
    expect(JSON.stringify(links)).not.toContain(token);
    expect(await apiOk("DELETE", `/api/connect-links/${str(obj(created.link).id)}`, { cookie: admin })).toEqual({ ok: true });
    expect((await api("GET", `/connect/${token}`)).status).toBe(410);
  });

  it("sends an OAuth callback without a sign-in back with an error", async () => {
    const google = await api("GET", "/api/oauth/google/callback?error=access_denied");
    expect(google.status).toBe(302);
    expect(google.headers.get("location")).toBe(`/publishing?view=channels&oauth_error=${encodeURIComponent("You cancelled the Google sign-in.")}`);
    const tiktok = await api("GET", "/api/oauth/tiktok/callback");
    expect(tiktok.headers.get("location")).toMatch(/^\/publishing\?view=channels&oauth_error=TikTok%20came%20back%20without%20a%20sign-in/);
    expect(blockedRequests()).toEqual([]);
  });
});

describe("publications and checks", () => {
  it("queues a publication for a connected account without posting it, lists and deletes it", async () => {
    const project = await seedProject();
    const account = await addAccount(str(project.id), "youtube", "Queue Channel");
    const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Queued video", status: "draft" }), "vid")[0];
    await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "approved" } });

    const queued = await apiOk("POST", "/api/publications", {
      cookie: admin,
      body: { videoId, platforms: [{ platform: "youtube", accountId: str(account.id), scheduledFor: "2030-01-01T10:00:00.000Z" }] },
    });
    const publication = obj(arr(queued.publications)[0]);
    expect(stable(publication)).toMatchInlineSnapshot(`
      {
        "accountId": "<soc-id>",
        "accountName": "Queue Channel",
        "createdAt": "<time>",
        "error": "",
        "id": "<pub-id>",
        "platform": "youtube",
        "platformPostId": null,
        "platformUrl": null,
        "postedAt": null,
        "privacy": "public",
        "retryCount": 0,
        "scheduledFor": "<time>",
        "startedAt": null,
        "status": "queued",
        "updatedAt": "<time>",
        "videoId": "<vid-id>",
        "views": null,
      }
    `);
    expect(blockedRequests()).toEqual([]);

    expect(arr((await apiOk("GET", `/api/publications?video=${videoId}`, { cookie: member })).publications)).toHaveLength(1);
    expect(obj((await apiOk("GET", `/api/publications/${str(publication.id)}`, { cookie: member })).publication).id).toBe(publication.id);
    expect((await api("GET", "/api/publications", { cookie: member })).json).toEqual({ error: "Provide ?video=<id>." });
    expect((await api("POST", "/api/publications", { cookie: admin, body: { videoId } })).json).toEqual({ error: "Provide platforms array." });
    expect(await apiOk("DELETE", `/api/publications/${str(publication.id)}`, { cookie: admin })).toEqual({ ok: true });
  });

  it("runs the platform checks for a video and lets a person acknowledge one", async () => {
    const project = await seedProject();
    const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Checked video", status: "draft" }), "vid")[0];
    const checks = arr((await apiOk("POST", `/api/videos/${videoId}/checks`, { cookie: member })).checks);
    expect(checks.map((c) => obj(c).platform)).toEqual(["facebook", "instagram", "tiktok", "youtube"]);
    expect(stable(checks.map((c) => ({ platform: obj(c).platform, verdict: obj(c).verdict })))).toMatchInlineSnapshot(`
      [
        {
          "platform": "facebook",
          "verdict": "fail",
        },
        {
          "platform": "instagram",
          "verdict": "fail",
        },
        {
          "platform": "tiktok",
          "verdict": "fail",
        },
        {
          "platform": "youtube",
          "verdict": "fail",
        },
      ]
    `);
    expect((await api("POST", `/api/videos/${videoId}/checks/myspace/ack`, { cookie: member })).json).toEqual({ error: "Unknown platform." });
    const ack = await api("POST", `/api/videos/${videoId}/checks/youtube/ack`, { cookie: member });
    expect({ status: ack.status, body: ack.status === 200 ? "acknowledged" : ack.json }).toMatchInlineSnapshot(`
      {
        "body": {
          "error": "A failed platform cannot be acknowledged; fix the video or skip that platform.",
        },
        "status": 409,
      }
    `);
  });
});

describe("analytics", () => {
  it("reports an empty dashboard and refreshes without calling a platform", async () => {
    const report = await apiOk("GET", "/api/analytics", { cookie: member });
    expect(shapeOf(report)).toMatchInlineSnapshot(`
      {
        "channels": [],
        "days": "number",
        "rows": [],
        "series": [],
      }
    `);
    const refreshed = await apiOk("POST", "/api/analytics/refresh", { cookie: member, body: { auto: true } });
    expect(refreshed).toMatchInlineSnapshot(`
      {
        "channels": 0,
        "errors": [],
        "skipped": 0,
        "videos": 0,
      }
    `);
    expect(blockedRequests()).toEqual([]);
  });

  it("tells Claude there is nothing to learn from yet", async () => {
    const project = await seedProject({ name: "Fresh channel" });
    expect(stableText(await mcpOk("get_performance", { project: str(project.id) }))).toMatchInlineSnapshot(`
      "# Performance: Fresh channel

      No posted video has statistics yet."
    `);
  });
});
