// Channel health (docs/platforms/FRAMEWORK.md, part 5): the page's API, the admin-only edits, the
// activity line when a channel turns amber or red, and get_channel_health for Claude.
// A posted publication can only come from a real platform upload, so the posted rows (and a WARN
// verdict for one of them) are written with SQL; everything else goes through the API and MCP.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

async function addAccount(projectId: string, platform: string, name: string): Promise<string> {
  const r = await apiOk("POST", "/api/social-accounts", {
    cookie: admin,
    body: { projectId, platform, displayName: name, platformAccountId: `${platform}-${name}` },
  });
  return str(obj(r.account).id);
}

/** A video registered through MCP and marked posted on the channel `hoursAgo` hours ago. */
async function postedVideo(projectId: string, accountId: string, platform: string, script: string, hoursAgo: number): Promise<string> {
  const videoId = idsIn(await mcpOk("add_video", { project: projectId, title: `Video ${hoursAgo}`, script, status: "draft" }), "vid")[0];
  const at = new Date(Date.now() - hoursAgo * 3_600_000).toISOString();
  await env.DB.prepare(
    "INSERT INTO publications (id, video_id, account_id, platform, status, privacy, posted_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'posted', 'public', ?, ?, ?)",
  )
    .bind(`pub_${videoId}`, videoId, accountId, platform, at, at, at)
    .run();
  return videoId;
}

async function healthOf(projectId: string): Promise<JsonObject[]> {
  return arr((await apiOk("GET", `/api/channel-health?project=${projectId}`, { cookie: member })).channels).map(obj);
}

async function activityOf(projectId: string): Promise<string[]> {
  const r = await apiOk("GET", `/api/activity?project=${projectId}`, { cookie: member });
  return arr(r.activity).map((a) => str(obj(a).summary));
}

describe("channel health", () => {
  it("is green for a quiet channel, with monetization by platform", async () => {
    const project = str((await seedProject({ name: "Quiet project" })).id);
    await addAccount(project, "youtube", "Quiet YT");
    await addAccount(project, "tiktok", "Quiet TT");
    const [tt, yt] = await healthOf(project);
    expect(yt).toMatchObject({
      platform: "youtube",
      status: "green",
      reasons: ["No strikes, pace within limits, scripts varied."],
      monetization: { payout: "program", state: "unknown" },
      pace: { uploads24h: 0, uploads7d: 0, dailyLimit: 2, weeklyLimit: 14, ownLimit: false },
      originality: { videos: 0, averageOverlap: null },
      warnShare: { published: 0, warned: 0 },
      incidents: [],
    });
    expect(tt).toMatchObject({ platform: "tiktok", monetization: { payout: "reach_only", state: "unknown" } });
    // A first green reading is not news.
    expect((await activityOf(project)).some((s) => s.includes("green"))).toBe(false);
  });

  it("turns amber on pace and repeated scripts, logs it once, and counts WARN posts", async () => {
    const project = str((await seedProject({ name: "Busy project" })).id);
    const account = await addAccount(project, "youtube", "Busy YT");
    const script = "Octopuses have three hearts and blue blood, and two hearts stop while they swim.";
    const first = await postedVideo(project, account, "youtube", script, 1);
    await postedVideo(project, account, "youtube", script, 2);
    await postedVideo(project, account, "youtube", `${script} Remarkable creatures.`, 3);
    await env.DB.prepare("INSERT INTO video_checks (video_id, platform, verdict, findings_json, checked_at) VALUES (?, 'youtube', 'warn', '[]', ?)")
      .bind(first, new Date().toISOString())
      .run();

    const [h] = await healthOf(project);
    expect(h.status).toBe("red");
    expect(h.reasons).toEqual([
      "Scripts overlap 100% on average: this reads as a template (inauthentic content).",
      "3 uploads in 24 hours, over the limit of 2 a day.",
    ]);
    expect(h.pace).toMatchObject({ uploads24h: 3, uploads7d: 3 });
    expect(h.originality).toEqual({ videos: 3, averageOverlap: 1 });
    expect(h.warnShare).toEqual({ published: 3, warned: 1 });

    await healthOf(project);
    const lines = (await activityOf(project)).filter((s) => s.includes("turned"));
    expect(lines).toEqual(["YouTube channel Busy YT turned red: Scripts overlap 100% on average: this reads as a template (inauthentic content)."]);

    // A higher own limit clears the pace reason; the overlap keeps it red.
    const raised = obj((await apiOk("PATCH", `/api/channel-health/${account}`, { cookie: admin, body: { dailyLimit: 5 } })).channel);
    expect(raised.pace).toMatchObject({ dailyLimit: 5, weeklyLimit: 35, ownLimit: true });
    expect(raised.reasons).toEqual(["Scripts overlap 100% on average: this reads as a template (inauthentic content)."]);
  });

  it("records a strike (red), resolves it (green again), and logs each step", async () => {
    const project = str((await seedProject({ name: "Strike project" })).id);
    const account = await addAccount(project, "youtube", "Strike YT");
    await healthOf(project);
    const today = new Date().toISOString().slice(0, 10);
    const struck = obj(
      (
        await apiOk("POST", `/api/channel-health/${account}/incidents`, {
          cookie: admin,
          body: { kind: "strike", happenedOn: today, note: "Community guidelines" },
        })
      ).channel,
    );
    expect(struck.status).toBe("red");
    const incident = obj(arr(struck.incidents)[0]);
    expect(incident).toMatchObject({ kind: "strike", happenedOn: today, note: "Community guidelines", createdBy: "Ada Admin", active: true });

    const cleared = obj((await apiOk("POST", `/api/channel-incidents/${str(incident.id)}/resolve`, { cookie: admin })).channel);
    expect(cleared.status).toBe("green");
    expect(obj(arr(cleared.incidents)[0])).toMatchObject({ active: false, resolvedBy: "Ada Admin" });

    const lines = await activityOf(project);
    expect(lines).toEqual(
      expect.arrayContaining([
        `Recorded a strike on YouTube channel Strike YT (${today})`,
        "YouTube channel Strike YT turned red: 1 active strike: another one can close the channel.",
        "Resolved a strike on YouTube channel Strike YT",
        "YouTube channel Strike YT is green again",
      ]),
    );
    expect((await api("POST", `/api/channel-incidents/${str(incident.id)}/resolve`, { cookie: admin })).status).toBe(409);
  });

  it("sets monetization by hand, refuses it on reach-only platforms, and checks its input", async () => {
    const project = str((await seedProject()).id);
    const yt = await addAccount(project, "youtube", "Money YT");
    const tt = await addAccount(project, "tiktok", "Money TT");
    const set = obj(
      (await apiOk("PATCH", `/api/channel-health/${yt}`, { cookie: admin, body: { monetization: "applied", monetizationNote: "Applied 3 Dec" } })).channel,
    );
    expect(set.monetization).toMatchObject({ payout: "program", state: "applied", note: "Applied 3 Dec", setBy: "Ada Admin" });

    const suspended = obj((await apiOk("PATCH", `/api/channel-health/${yt}`, { cookie: admin, body: { monetization: "suspended" } })).channel);
    expect(suspended).toMatchObject({ status: "red", monetization: { note: "Applied 3 Dec" } });

    const refusals = await Promise.all([
      api("PATCH", `/api/channel-health/${tt}`, { cookie: admin, body: { monetization: "monetized" } }),
      api("PATCH", `/api/channel-health/${yt}`, { cookie: admin, body: { monetization: "rich" } }),
      api("PATCH", `/api/channel-health/${yt}`, { cookie: admin, body: { dailyLimit: 0 } }),
      api("PATCH", `/api/channel-health/${yt}`, { cookie: admin, body: {} }),
      api("POST", `/api/channel-health/${yt}/incidents`, { cookie: admin, body: { kind: "strike", happenedOn: "12/03/2026" } }),
      api("POST", `/api/channel-health/${yt}/incidents`, { cookie: admin, body: { kind: "ban", happenedOn: "2026-12-01" } }),
    ]);
    expect(refusals.map((r) => [r.status, obj(r.json).error])).toEqual([
      [400, "TikTok does not pay our channels (reach only); there is no monetization status to set."],
      [400, "Monetization must be one of: unknown, not_eligible, eligible, applied, monetized, suspended."],
      [400, "The daily limit is a whole number from 1 to 50, or null for the platform's default."],
      [400, "Send monetization or dailyLimit."],
      [400, "Give the date on the notice as YYYY-MM-DD."],
      [400, "Kind must be strike or warning."],
    ]);
    expect((await api("PATCH", "/api/channel-health/soc_missing", { cookie: admin, body: { dailyLimit: 3 } })).status).toBe(404);
  });

  it("lets members read but only admins change it, and refuses the signed out", async () => {
    const project = str((await seedProject()).id);
    const yt = await addAccount(project, "youtube", "Gate YT");
    expect((await api("GET", "/api/channel-health")).status).toBe(401);
    expect((await api("PATCH", `/api/channel-health/${yt}`, { cookie: member, body: { dailyLimit: 3 } })).status).toBe(403);
    expect((await api("POST", `/api/channel-health/${yt}/incidents`, { cookie: member, body: { kind: "warning", happenedOn: "2026-12-01" } })).status).toBe(
      403,
    );
  });
});

describe("get_channel_health", () => {
  it("reports a project's channels with what to do about red and amber", async () => {
    const project = str((await seedProject({ name: "MCP health" })).id);
    const yt = await addAccount(project, "youtube", "Mcp YT");
    await apiOk("POST", `/api/channel-health/${yt}/incidents`, { cookie: admin, body: { kind: "warning", happenedOn: new Date().toISOString().slice(0, 10) } });
    const text = await mcpOk("get_channel_health", { project });
    expect(text).toContain("RED: do not publish or schedule anything to this channel");
    expect(text).toContain("## YouTube · Mcp YT — AMBER");
    expect(text).toContain("- 1 policy warning in the last 90 days.");
    expect(text).toContain("- Monetization: YouTube Partner Program: unknown");
    expect(text).toContain("- Pace: 0 uploads in 24 h (limit 2), 0 in 7 days (limit 14)");

    const one = await mcpOk("get_channel_health", { channel: yt });
    expect(one).toContain(`channel id \`${yt}\``);
    const missing = await mcpCall("get_channel_health", { channel: "soc_missing" });
    expect(missing.isError).toBe(true);
  });
});
