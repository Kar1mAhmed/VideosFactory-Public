// The rules registry (docs/platforms/FRAMEWORK.md, part 1) end to end: the seeded table, the Rules
// page's API (everyone reads, admins edit, approve and reject), the watcher's MCP tools (which never
// activate a rule), the re-check of videos in review when the rules change, and the AI label that
// follows a style marked realistic.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "../../shared/domain/platform-rules";
import { signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts, one octopus.", hashtags: ["Shorts"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts, really.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "The octopus has three.", hashtags: ["octopus"] },
};

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

const listRules = async (): Promise<JsonObject[]> => arr((await apiOk("GET", "/api/platform-rules", { cookie: member })).rules).map(obj);
const ruleRow = async (id: string, status = "active") => (await listRules()).find((r) => r.id === id && r.status === status);

/** A 30-second vertical video waiting in review, in a new project. */
async function videoInReview(): Promise<{ videoId: string; project: JsonObject }> {
  const project = await seedProject();
  const reply = await mcpOk("add_video", {
    project: str(project.id),
    title: "Octopus hearts",
    status: "draft",
    captions: CAPTIONS,
    duration_ms: 30_000,
    width: 1080,
    height: 1920,
  });
  const videoId = idsIn(reply, "vid")[0];
  await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "review" } });
  return { videoId, project };
}

const checksOf = async (videoId: string) => arr((await apiOk("GET", `/api/videos/${videoId}/checks`, { cookie: member })).checks).map(obj);
const checkOf = async (videoId: string, platform: string) => (await checksOf(videoId)).find((c) => c.platform === platform) ?? {};
const ruleIds = (check: JsonObject) => arr(check.findings).map((f) => str(obj(f).rule));

describe("the seeded registry", () => {
  it("holds every rule the gate runs, active, with its source", async () => {
    const rows = await listRules();
    expect(rows.length).toBe(DEFAULT_RULES.length);
    const tt = rows.find((r) => r.id === "TT-M1");
    expect(tt).toMatchObject({
      status: "active",
      platform: "tiktok",
      level: "warn",
      params: { minSeconds: 61 },
      sourceUrl: "https://www.tiktok.com/creator-academy/article/monetization-creativity-program-video-eligible",
      stale: false,
      hasCheck: true,
    });
  });

  it("needs a sign-in to read", async () => {
    expect((await api("GET", "/api/platform-rules")).status).toBe(401);
  });
});

describe("editing a rule (admins)", () => {
  it("refuses a member", async () => {
    const tt = await ruleRow("TT-T8");
    expect((await api("PATCH", `/api/platform-rules/${str(tt?.uid)}`, { cookie: member, body: { level: "warn" } })).status).toBe(403);
  });

  it("refuses a param the rule does not read", async () => {
    const tt = await ruleRow("TT-T8");
    const res = await api("PATCH", `/api/platform-rules/${str(tt?.uid)}`, { cookie: admin, body: { params: { maxGb: 4 } } });
    expect(res.status).toBe(400);
    expect(res.json?.error).toMatch(/no param "maxGb"/);
  });

  it("stores the change, logs who made it, and re-checks the videos in review", async () => {
    const { videoId } = await videoInReview();
    expect(ruleIds(await checkOf(videoId, "tiktok"))).toContain("TT-M1");

    const rule = await ruleRow("TT-M1");
    const done = await apiOk("PATCH", `/api/platform-rules/${str(rule?.uid)}`, { cookie: admin, body: { params: { minSeconds: 20 }, verified: true } });
    expect(obj(done.rule)).toMatchObject({ id: "TT-M1", params: { minSeconds: 20 }, updatedBy: "Ada Admin" });
    expect(done.rechecked).toBeGreaterThanOrEqual(1);
    expect(str(obj(done.rule).verifiedAt) > "2026-12-01T00:00:00.000Z").toBe(true);
    // A 30-second video now meets the (changed) Creator Rewards length.
    expect(ruleIds(await checkOf(videoId, "tiktok"))).not.toContain("TT-M1");

    // Switched off, and on again.
    await apiOk("PATCH", `/api/platform-rules/${str(rule?.uid)}`, { cookie: admin, body: { params: { minSeconds: 61 }, status: "retired" } });
    expect(ruleIds(await checkOf(videoId, "tiktok"))).not.toContain("TT-M1");
    await apiOk("PATCH", `/api/platform-rules/${str(rule?.uid)}`, { cookie: admin, body: { status: "active" } });
    expect(ruleIds(await checkOf(videoId, "tiktok"))).toContain("TT-M1");

    const log = arr((await apiOk("GET", "/api/activity", { cookie: admin })).activity).map(obj);
    expect(log.some((l) => l.entity_type === "platform_rule" && str(l.summary).startsWith("TT-M1"))).toBe(true);
  });
});

describe("the watcher's MCP tools", () => {
  it("lists the active rules with their source and quote", async () => {
    const list = JSON.parse(await mcpOk("list_platform_rules", { platform: "youtube" })) as JsonObject[];
    expect(list.every((r) => r.platform === "youtube")).toBe(true);
    expect(list.find((r) => r.id === "YT-T2")).toMatchObject({
      status: "active",
      source_url: "https://support.google.com/youtube/answer/10059070",
      source_quote: "You can upload Short videos with a maximum resolution of 1080p",
      stale: false,
    });
  });

  it("refuses a proposal without its evidence", async () => {
    expect(
      (await mcpCall("propose_rule_change", { rule_id: "YT-T4", source_url: "https://support.google.com/youtube/answer/15424877", reason: "Longer Shorts" }))
        .isError,
    ).toBe(true);
  });

  it("writes a proposal that changes nothing until a person approves it", async () => {
    const { videoId } = await videoInReview();
    const reply = await mcpOk("propose_rule_change", {
      rule_id: "FB-T5",
      params: { minSeconds: 3, maxSeconds: 20 },
      source_url: "https://developers.facebook.com/documentation/video-api/guides/reels-publishing",
      source_quote: "Reels must be between 3 and 20 seconds",
      reason: "Meta shortened Reels to 20 seconds.",
    });
    expect(reply).toMatch(/waiting for a person to approve it/);
    const proposal = await ruleRow("FB-T5", "proposed");
    expect(proposal).toMatchObject({
      params: { minSeconds: 3, maxSeconds: 20 },
      reason: "Meta shortened Reels to 20 seconds.",
      createdBy: "Claude (Test session)",
    });
    // The gate still uses the active rule: 30 s is a fine Reel.
    expect(ruleIds(await checkOf(videoId, "facebook"))).not.toContain("FB-T5");
    await apiOk("POST", `/api/videos/${videoId}/checks`, { cookie: member });
    expect(ruleIds(await checkOf(videoId, "facebook"))).not.toContain("FB-T5");

    // A member cannot approve.
    expect((await api("POST", `/api/platform-rules/${str(proposal?.uid)}/approve`, { cookie: member })).status).toBe(403);

    // An admin approves: the old row retires, the proposal is the rule, the video is re-checked.
    const done = await apiOk("POST", `/api/platform-rules/${str(proposal?.uid)}/approve`, { cookie: admin });
    expect(obj(done.rule)).toMatchObject({ status: "active", updatedBy: "Ada Admin" });
    expect(done.rechecked).toBeGreaterThanOrEqual(1);
    const rows = (await listRules()).filter((r) => r.id === "FB-T5");
    expect(rows.map((r) => r.status).sort()).toEqual(["active", "retired"]);
    expect(ruleIds(await checkOf(videoId, "facebook"))).toContain("FB-T5");

    // Approving twice is refused.
    expect((await api("POST", `/api/platform-rules/${str(proposal?.uid)}/approve`, { cookie: admin })).status).toBe(409);
  });

  it("records a rejected proposal and leaves the rule alone", async () => {
    await mcpOk("propose_rule_change", {
      rule_id: "IG-T7",
      retire: true,
      source_url: "https://developers.facebook.com/documentation/instagram-platform/instagram-graph-api/reference/ig-user/media",
      source_quote: "Maximum file size: 1 GB",
      reason: "The cap looks gone.",
    });
    const proposal = await ruleRow("IG-T7", "proposed");
    const done = await apiOk("POST", `/api/platform-rules/${str(proposal?.uid)}/reject`, { cookie: admin });
    expect(obj(done.rule)).toMatchObject({ status: "rejected", retire: true });
    expect(await ruleRow("IG-T7")).toMatchObject({ status: "active" });
  });

  it("confirms rules found unchanged", async () => {
    await env.DB.prepare("UPDATE platform_rules SET verified_at = '2026-01-01T00:00:00.000Z' WHERE id = 'YT-M2'").run();
    expect(await ruleRow("YT-M2")).toMatchObject({ stale: true });
    expect(await mcpOk("mark_rules_verified", { rule_ids: ["YT-M2", "NO-SUCH"] })).toBe("Confirmed 1 active rule as verified today.");
    expect(await ruleRow("YT-M2")).toMatchObject({ stale: false });
  });
});

describe("the AI label follows the style", () => {
  it("adds the label finding on every platform once the project's style is marked realistic", async () => {
    const { videoId, project } = await videoInReview();
    expect((await checksOf(videoId)).flatMap(ruleIds)).not.toContain("YT-P1");

    await mcpOk("update_style", { style: str(project.styleId), tokens: { disclosure: { realistic: true } }, note: "Uses AI footage" });
    await apiOk("POST", `/api/videos/${videoId}/checks`, { cookie: member });

    const checks = await checksOf(videoId);
    const ai = checks.map((c) =>
      arr(c.findings)
        .map(obj)
        .find((f) => ["YT-P1", "TT-P2", "IG-P3", "FB-P3"].includes(str(f.rule))),
    );
    expect(ai.map((f) => f?.rule).sort()).toEqual(["FB-P3", "IG-P3", "TT-P2", "YT-P1"]);
    expect(str(ai[0]?.message)).toContain("photorealistic scenes");
    expect(str(ai[0]?.source)).toMatch(/^https:\/\//);
  });
});
