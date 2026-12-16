// Scheduling from a Claude session (schedule_video, list_publications, reschedule_publication,
// cancel_publication): the same publication rows as the Publishing page, Cairo times stored as
// UTC, approval only with a person's words, RED refused unless overridden, and every step in the
// activity log. Future rows stay queued; a "now" slot uploads during the call (to a mocked YouTube).
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { mockFetch } from "../helpers/fetch-mock";
import { linksIn } from "../helpers/files";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0, 109, 112, 52, 50, 105, 115, 111, 109]);
const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts.", hashtags: ["Shorts"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "Three.", hashtags: ["octopus"] },
};

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

async function addYouTube(projectId: string, name: string, platform = "youtube"): Promise<string> {
  const account = obj(
    (
      await apiOk("POST", "/api/social-accounts", {
        cookie: admin,
        body: { projectId, platform, displayName: name, platformAccountId: `${platform}-${name}` },
      })
    ).account,
  );
  await apiOk("POST", `/api/social-accounts/${str(account.id)}/tokens`, { cookie: admin, body: { accessToken: "yt-access", expiresInSeconds: 3600 } });
  return str(account.id);
}

async function videoIn(projectId: string, status: "review" | "approved", title = "Octopus hearts"): Promise<string> {
  const reply = await mcpOk("add_video", { project: projectId, title, status: "draft", captions: CAPTIONS });
  const videoId = idsIn(reply, "vid")[0];
  expect((await api("PUT", linksIn(reply)[0], { body: MP4, headers: { "content-type": "video/mp4" } })).status).toBe(200);
  await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status } });
  return videoId;
}

const stored = (id: string) => env.DB.prepare("SELECT * FROM publications WHERE id = ?").bind(id).first<Record<string, unknown>>();
const activity = async (projectId: string) =>
  arr((await apiOk("GET", `/api/activity?project=${projectId}`, { cookie: member })).activity).map((a) => str(obj(a).summary));

describe("schedule_video and friends", () => {
  it("schedules in Cairo time, lists, reschedules and cancels", async () => {
    const project = str((await seedProject({ name: "Schedule project" })).id);
    const channel = await addYouTube(project, "Sched YT");
    const video = await videoIn(project, "approved");

    const reply = await mcpOk("schedule_video", { video, slots: [{ channel: "youtube", scheduled_for: "2099-06-01T20:00" }] });
    const pub = idsIn(reply, "pub")[0];
    expect(reply).toContain("1 Jun 2099, 20:00 Cairo time (17:00 UTC)"); // Cairo is UTC+3 in summer
    expect(await stored(pub)).toMatchObject({
      video_id: video,
      account_id: channel,
      platform: "youtube",
      status: "queued",
      privacy: "public",
      scheduled_for: "2099-06-01T17:00:00.000Z",
    });

    // The page sees the same row.
    const listed = arr((await apiOk("GET", `/api/publications?video=${video}`, { cookie: member })).publications).map(obj);
    expect(listed.map((p) => p.id)).toEqual([pub]);

    expect(await mcpOk("list_publications", { project })).toContain(pub);
    expect(await mcpOk("list_publications", { video, status: "posted" })).toBe("No publications match.");

    await mcpOk("reschedule_publication", { publication: pub, scheduled_for: "2099-12-12T17:00", time_zone: "Africa/Cairo" });
    expect((await stored(pub))?.scheduled_for).toBe("2099-12-12T15:00:00.000Z"); // UTC+2 in winter
    await mcpOk("reschedule_publication", { publication: pub, scheduled_for: "2099-12-13T15:00:00Z" });
    expect((await stored(pub))?.scheduled_for).toBe("2099-12-13T15:00:00.000Z");

    expect((await mcpCall("reschedule_publication", { publication: pub, scheduled_for: "2001-01-01T10:00" })).text).toContain("in the past");

    await mcpOk("cancel_publication", { publication: pub });
    expect(await stored(pub)).toBeNull();

    const lines = await activity(project);
    expect(lines.some((l) => l.startsWith("Scheduled Octopus hearts: Sched YT (youtube) at 1 Jun 2099, 20:00 Cairo time"))).toBe(true);
    expect(lines.some((l) => l.startsWith("Moved the post of Octopus hearts"))).toBe(true);
    expect(lines.some((l) => l.startsWith("Cancelled the queued post of Octopus hearts"))).toBe(true);
  });

  it("approves a video in review only with the person's words", async () => {
    const project = str((await seedProject({ name: "Approve project" })).id);
    const channel = await addYouTube(project, "Approve YT");
    const video = await videoIn(project, "review", "Review me");
    const slots = [{ channel, scheduled_for: "2099-01-01T12:00" }];

    const refused = await mcpCall("schedule_video", { video, slots });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("in review, not approved");
    expect((await mcpCall("schedule_video", { video, slots, approved_by_person: true })).text).toContain("person's own words");

    const ok = await mcpOk("schedule_video", { video, slots, approved_by_person: true, approval_reason: "Approve it and schedule it for 12:00" });
    expect(ok).toContain("Approved **Review me**");
    expect((await env.DB.prepare("SELECT status FROM videos WHERE id = ?").bind(video).first<{ status: string }>())?.status).toBe("approved");
    expect(await activity(project)).toContain('Approved Review me because a person asked in chat: "Approve it and schedule it for 12:00"');
  });

  it("refuses a RED channel unless the person overrides it, and records the override", async () => {
    const project = str((await seedProject({ name: "Red project" })).id);
    const channel = await addYouTube(project, "Red YT");
    const today = new Date().toISOString().slice(0, 10);
    await apiOk("POST", `/api/channel-health/${channel}/incidents`, { cookie: admin, body: { kind: "strike", happenedOn: today, note: "Test strike" } });
    const video = await videoIn(project, "approved", "Red video");
    const slots = [{ channel, scheduled_for: "2099-01-02T17:00" }];

    const refused = await mcpCall("schedule_video", { video, slots });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("is RED");
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM publications WHERE video_id = ?").bind(video).first<{ n: number }>()).toEqual({ n: 0 });

    const ok = await mcpOk("schedule_video", { video, slots, override_red_health: true, override_reason: "Ignore the RED status for now" });
    expect(ok).toContain("is RED");
    expect(idsIn(ok, "pub")).toHaveLength(1);
    expect((await activity(project)).some((l) => l.includes("although it is RED") && l.includes('"Ignore the RED status for now"'))).toBe(true);
  });

  it('uploads a "now" slot during the call and answers with its result, not queued', async () => {
    const project = str((await seedProject({ name: "Now project" })).id);
    await addYouTube(project, "Now YT");
    const video = await videoIn(project, "approved", "Now video");
    // YouTube refuses the upload session: the post fails at once, so it was tried in the call.
    mockFetch(
      "https://www.googleapis.com/upload/youtube/",
      () => new Response(JSON.stringify({ error: { code: 403, message: "quotaExceeded" } }), { status: 403 }),
    );

    const reply = await mcpOk("schedule_video", { video, slots: [{ channel: "youtube", scheduled_for: "now" }] });
    const pub = idsIn(reply, "pub")[0];
    expect(reply).toContain("**failed**");
    expect((await stored(pub))?.status).toBe("failed");
  });

  it("refuses a TikTok channel until the person chose the video's TikTok settings, then reuses them", async () => {
    const project = str((await seedProject({ name: "Tok project" })).id);
    const channel = await addYouTube(project, "Tok", "tiktok");
    const video = await videoIn(project, "approved", "Tok video");
    const later = "2099-01-01T10:00Z";

    const refused = await mcpCall("schedule_video", { video, slots: [{ channel, scheduled_for: later }] });
    expect(refused.text).toContain("TikTok needs the person's own choices");
    expect(refused.text).toContain(`/publishing?view=ready&send=${video}`);
    expect(idsIn(refused.text, "pub")).toHaveLength(0);

    // The person chose in the send dialog, and that post failed: Claude's post reuses the choices.
    const tiktok = {
      privacy: "SELF_ONLY",
      allowComments: true,
      allowDuet: false,
      allowStitch: false,
      disclose: false,
      yourBrand: false,
      brandedContent: false,
    };
    const queued = await apiOk("POST", "/api/publications", {
      cookie: admin,
      body: { videoId: video, platforms: [{ platform: "tiktok", accountId: channel, scheduledFor: later, tiktok }] },
    });
    await env.DB.prepare("UPDATE publications SET status = 'failed' WHERE id = ?")
      .bind(str(obj(arr(queued.publications)[0]).id))
      .run();

    const ok = await mcpOk("schedule_video", { video, slots: [{ channel, scheduled_for: later }] });
    const pub = idsIn(ok, "pub")[0];
    expect(
      JSON.parse(
        String((await env.DB.prepare("SELECT options_json FROM publications WHERE id = ?").bind(pub).first<{ options_json: string }>())?.options_json),
      ),
    ).toEqual(tiktok);
  });

  it("refuses what the page would not offer", async () => {
    const project = str((await seedProject({ name: "Refuse project" })).id);
    const channel = await addYouTube(project, "Refuse YT");
    const video = await videoIn(project, "approved", "Refuse video");
    expect((await mcpCall("schedule_video", { video, slots: [{ channel: "tiktok", scheduled_for: "now" }] })).text).toContain("no tiktok channel");
    expect((await mcpCall("schedule_video", { video, slots: [{ channel, scheduled_for: "tomorrow" }] })).text).toContain("is not a time");
    expect((await mcpCall("schedule_video", { video, slots: [{ channel, scheduled_for: "2099-01-01T10:00", time_zone: "Mars/Base" }] })).text).toContain(
      "not a time zone",
    );
    expect((await mcpCall("schedule_video", { video, slots: [{ channel, scheduled_for: "2099-01-01T10:00", privacy: "unlisted" }] })).text).toContain(
      "always public",
    );
  });
});
