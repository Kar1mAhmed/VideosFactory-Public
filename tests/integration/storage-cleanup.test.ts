// The storage cleanup: a daily job (and a dry run on request) that deletes a video's file from R2
// once it is posted on every platform. It ships in dry-run mode; only an admin switches it to
// delete. The video keeps its row, links and script, and everything that reads the file says it is gone.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { runStorageCleanup } from "../../src/worker/features/publishing";
import { signIn } from "../helpers/auth";
import { linksIn, pngBytes } from "../helpers/files";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0, 109, 112, 52, 50, 105, 115, 111, 109]);
const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts.", hashtags: ["Shorts"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "Three.", hashtags: ["octopus"] },
};
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (n: number) => new Date(Date.now() - n * DAY).toISOString();

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

const setMode = (mode: "dry-run" | "delete", waitDays = 7) => apiOk("PUT", "/api/storage-cleanup", { cookie: admin, body: { mode, waitDays } });
const row = (id: string) => env.DB.prepare("SELECT * FROM videos WHERE id = ?").bind(id).first<Record<string, unknown>>();
const inR2 = async (key: unknown) => (await env.ASSETS_BUCKET.head(String(key))) !== null;

interface Made {
  id: string;
  project: string;
  keys: { file: string; poster: string; preview: string };
  download: string;
}

/** A video with its three objects in R2, posted by hand on YouTube `postedDaysAgo` days ago (it is published then). */
async function postedVideo(title: string, postedDaysAgo = 8): Promise<Made> {
  const project = str((await seedProject({ name: `Cleanup ${title}` })).id);
  const reply = await mcpOk("add_video", { project, title, status: "draft", captions: CAPTIONS, script: `Script of ${title}` });
  const id = idsIn(reply, "vid")[0];
  const [filePut, posterPut, previewPut] = linksIn(reply);
  await apiOk("PUT", filePut, { body: MP4, headers: { "content-type": "video/mp4" } });
  await apiOk("PUT", posterPut, { body: pngBytes(), headers: { "content-type": "image/png" } });
  await apiOk("PUT", previewPut, { body: MP4, headers: { "content-type": "video/mp4" } });
  await apiOk("POST", `/api/videos/${id}/manual-posts`, { cookie: member, body: { platform: "youtube", url: `https://youtube.com/shorts/${id}` } });
  await env.DB.prepare("UPDATE manual_posts SET created_at = ? WHERE video_id = ?").bind(daysAgo(postedDaysAgo), id).run();
  const v = (await row(id)) as { file_key: string; poster_key: string; preview_key: string };
  const get = await mcpOk("get_video", { video: id });
  const download = linksIn(get).find((l) => l.startsWith("/api/dl/videos/")) ?? "";
  return { id, project, keys: { file: v.file_key, poster: v.poster_key, preview: v.preview_key }, download };
}

describe("settings and the dry-run button (admins only)", () => {
  it("refuses a signed-out person and a member", async () => {
    for (const [method, path] of [
      ["GET", "/api/storage-cleanup"],
      ["PUT", "/api/storage-cleanup"],
      ["POST", "/api/storage-cleanup/dry-run"],
    ] as const) {
      const body = method === "GET" ? undefined : {};
      expect((await api(method, path, { body })).status).toBe(401);
      expect((await api(method, path, { cookie: member, body })).status).toBe(403);
    }
  });

  it("starts in dry-run mode with a 7 day wait and no last run", async () => {
    await env.DB.prepare("DELETE FROM settings WHERE key LIKE 'r2_cleanup_%'").run(); // other tests in this file may have saved settings
    expect(await apiOk("GET", "/api/storage-cleanup", { cookie: admin })).toMatchObject({ mode: "dry-run", waitDays: 7, lastRun: null, maxPerRun: 25 });
  });

  it("refuses a bad mode or wait, and saves a good one with a log line", async () => {
    expect((await api("PUT", "/api/storage-cleanup", { cookie: admin, body: { mode: "nuke" } })).status).toBe(400);
    expect((await api("PUT", "/api/storage-cleanup", { cookie: admin, body: { waitDays: -1 } })).status).toBe(400);
    expect((await api("PUT", "/api/storage-cleanup", { cookie: admin, body: { waitDays: 1.5 } })).status).toBe(400);
    expect(await setMode("dry-run", 3)).toMatchObject({ mode: "dry-run", waitDays: 3 });
    const lines = await env.DB.prepare("SELECT summary FROM activity WHERE summary LIKE 'Storage cleanup:%'").all<{ summary: string }>();
    expect(lines.results.some((l) => l.summary.endsWith("to 3 days"))).toBe(true);
    await setMode("dry-run", 7);
  });
});

describe("a dry run", () => {
  it("lists what would be deleted and deletes nothing, from the button, the cron and the MCP tool", async () => {
    await setMode("dry-run", 7);
    const v = await postedVideo("Dry run video");

    const button = obj((await apiOk("POST", "/api/storage-cleanup/dry-run", { cookie: admin })).lastRun);
    expect(button).toMatchObject({ dryRun: true, trigger: "person" });
    expect(arr(button.candidates).map((c) => str(obj(c).videoId))).toContain(v.id);
    expect(arr(button.candidates).every((c) => obj(c).deletedAt === null)).toBe(true);

    const tool = await mcpOk("preview_storage_cleanup");
    expect(tool).toContain("Nothing was deleted");
    expect(tool).toContain(v.id);

    const cron = await runStorageCleanup(env, { trigger: "schedule" });
    expect(cron).toMatchObject({ dryRun: true, trigger: "schedule" });
    expect(cron.candidates.map((c) => c.videoId)).toContain(v.id);

    for (const key of Object.values(v.keys)) expect(await inR2(key)).toBe(true);
    expect(await row(v.id)).toMatchObject({ file_key: v.keys.file, poster_key: v.keys.poster, preview_key: v.keys.preview, file_removed_at: null });
    expect(await apiOk("GET", "/api/storage-cleanup", { cookie: admin })).toMatchObject({ lastRun: { trigger: "schedule", dryRun: true } });
  });

  it("never deletes from the button or the tool, even when the mode is delete", async () => {
    await setMode("delete", 7);
    const v = await postedVideo("Preview in delete mode");
    await apiOk("POST", "/api/storage-cleanup/dry-run", { cookie: admin });
    await mcpOk("preview_storage_cleanup");
    expect(await inR2(v.keys.file)).toBe(true);
    expect(await row(v.id)).toMatchObject({ file_key: v.keys.file });
    await setMode("dry-run");
  });
});

describe("real deletion", () => {
  it("deletes the file, poster and preview, keeps the video, and everything that reads the file says it is gone", async () => {
    await setMode("delete", 7);
    const v = await postedVideo("Deleted video");
    const run = await runStorageCleanup(env, { trigger: "schedule" });
    expect(run).toMatchObject({ dryRun: false });
    expect(run.candidates.find((c) => c.videoId === v.id)).toMatchObject({ deletedAt: expect.stringMatching(/^\d{4}-/) });

    for (const key of Object.values(v.keys)) expect(await inR2(key)).toBe(false);
    expect(await row(v.id)).toMatchObject({
      file_key: null,
      poster_key: null,
      preview_key: null,
      file_removed_reason: "auto-cleanup",
      status: "published",
      script: "Script of Deleted video",
    });
    expect(await row(v.id)).toMatchObject({ file_removed_at: expect.stringMatching(/^\d{4}-/) });
    expect(await env.DB.prepare("SELECT COUNT(*) AS n FROM manual_posts WHERE video_id = ?").bind(v.id).first<{ n: number }>()).toEqual({ n: 1 });

    // The dashboard: no 500, the video says why its file is gone.
    const shown = obj((await apiOk("GET", `/api/videos/${v.id}`, { cookie: member })).video);
    expect(shown).toMatchObject({ hasFile: false, hasPoster: false, hasPreview: false, fileRemovedReason: "auto-cleanup", status: "published" });
    const noFile = await api("GET", `/api/videos/${v.id}/file`, { cookie: member });
    expect(noFile.status).toBe(410);
    expect(str(noFile.json?.error)).toContain("after the video was posted on every platform");
    expect((await api("GET", "/api/videos", { cookie: member })).status).toBe(200);

    // Claude: get_video says so, with the links still listed; the old download link answers 410 with the reason.
    const get = await mcpOk("get_video", { video: v.id });
    expect(get).toContain("after the video was posted on every platform");
    expect(get).toContain(`https://youtube.com/shorts/${v.id}`);
    expect(await mcpOk("list_videos", { project: v.project })).toContain("MP4 removed after publishing");
    const gone = await api("GET", v.download);
    expect(gone.status).toBe(410);
    expect(str(gone.json?.error)).toContain("removed from storage");

    // The log says what went.
    const feed = arr((await apiOk("GET", `/api/activity?project=${v.project}`, { cookie: member })).activity).map((a) => str(obj(a).summary));
    expect(feed.find((s) => s.startsWith("Deleted the file of Deleted video"))).toContain(v.keys.file);

    // A second run has nothing to do for it.
    expect((await runStorageCleanup(env, { trigger: "schedule" })).candidates.map((c) => c.videoId)).not.toContain(v.id);
    await setMode("dry-run");
  });

  it("lets a person upload a new file afterwards (replace_video_file), which clears the removed mark", async () => {
    await setMode("delete", 7);
    const v = await postedVideo("Re-uploaded video");
    await runStorageCleanup(env, { trigger: "schedule" });
    await setMode("dry-run");
    expect(await row(v.id)).toMatchObject({ file_key: null, file_removed_reason: "auto-cleanup" });

    const reply = await mcpOk("replace_video_file", { video: v.id, reason: "post it on TikTok too" });
    const [filePut] = linksIn(reply);
    await apiOk("PUT", filePut, { body: MP4, headers: { "content-type": "video/mp4" } });
    const after = await row(v.id);
    expect(after).toMatchObject({ file_removed_at: null, file_removed_reason: null, status: "published" });
    expect(await inR2(after?.file_key)).toBe(true);
    expect(obj((await apiOk("GET", `/api/videos/${v.id}`, { cookie: member })).video)).toMatchObject({ hasFile: true, fileRemovedReason: null });
  });

  it("deletes nothing when the wait is not over", async () => {
    await setMode("delete", 7);
    const v = await postedVideo("Too fresh", 3);
    const run = await runStorageCleanup(env, { trigger: "schedule" });
    expect(run.keptByReason.waiting).toBeGreaterThanOrEqual(1);
    expect(run.kept.find((k) => k.videoId === v.id)).toMatchObject({ reason: "waiting" });
    expect(await inR2(v.keys.file)).toBe(true);
    await setMode("dry-run");
  });

  it("keeps the file of a video with a failed or still scheduled post, or never scheduled", async () => {
    await setMode("delete", 0);
    const failed = await postedVideo("Failed somewhere");
    const queued = await postedVideo("Still queued");
    for (const [video, status] of [
      [failed, "failed"],
      [queued, "queued"],
    ] as const) {
      const account = obj(
        (
          await apiOk("POST", "/api/social-accounts", {
            cookie: admin,
            body: { projectId: video.project, platform: "tiktok", displayName: `TT ${status}`, platformAccountId: `tt-${status}` },
          })
        ).account,
      );
      await env.DB.prepare(
        "INSERT INTO publications (id, video_id, account_id, platform, status, privacy, options_json, error, retry_count, created_at, updated_at) VALUES (?, ?, ?, 'tiktok', ?, 'public', '{}', '', 0, ?, ?)",
      )
        .bind(`pub_${status}0000000000`, video.id, str(account.id), status, daysAgo(9), daysAgo(9))
        .run();
    }
    // Never scheduled: published by status only, with no post of any kind.
    const bare = await postedVideo("Never scheduled");
    await env.DB.prepare("DELETE FROM manual_posts WHERE video_id = ?").bind(bare.id).run();

    const run = await runStorageCleanup(env, { trigger: "schedule" });
    const reason = (id: string) => run.kept.find((k) => k.videoId === id)?.reason;
    expect(reason(failed.id)).toBe("failed");
    expect(reason(queued.id)).toBe("still-scheduled");
    for (const v of [failed, queued, bare]) expect(await inR2(v.keys.file)).toBe(true);
    await setMode("dry-run");
  });

  it("keeps a file that another row uses, and never touches a key outside the video's own", async () => {
    await setMode("delete", 0);
    const shared = await postedVideo("Shared file");
    const other = await postedVideo("Other video");
    await env.DB.prepare("UPDATE videos SET file_key = ? WHERE id = ?").bind(shared.keys.file, other.id).run();
    await env.DB.prepare("UPDATE videos SET poster_key = 'assets/not-ours.png' WHERE id = ?").bind(shared.id).run();
    await env.ASSETS_BUCKET.put("assets/not-ours.png", pngBytes());

    const run = await runStorageCleanup(env, { trigger: "schedule" });
    expect(run.kept.find((k) => k.videoId === shared.id)).toMatchObject({ reason: "shared-file" });
    expect(await inR2(shared.keys.file)).toBe(true);
    // The other video's own file key now belongs to someone else's row, so it is not its own either.
    expect(run.candidates.map((c) => c.videoId)).not.toContain(shared.id);
    expect(await inR2("assets/not-ours.png")).toBe(true);
    await setMode("dry-run");
  });

  it("deletes at most 25 videos in one run and leaves the rest for the next", async () => {
    await setMode("delete", 0);
    const project = str((await seedProject({ name: "Cap project" })).id);
    for (let i = 0; i < 27; i++) {
      const id = `vid_cap${String(i).padStart(10, "0")}`;
      const key = `videos/${id}-aaaaaaaa.mp4`;
      await env.ASSETS_BUCKET.put(key, MP4);
      await env.DB.prepare(
        "INSERT INTO videos (id, project_id, title, status, file_key, content_type, size, created_at, updated_at) VALUES (?, ?, ?, 'published', ?, 'video/mp4', 24, ?, ?)",
      )
        .bind(id, project, `Cap ${i}`, key, daysAgo(400), daysAgo(400))
        .run();
      await env.DB.prepare(
        "INSERT INTO manual_posts (id, video_id, platform, url, created_by, created_at) VALUES (?, ?, 'youtube', 'https://youtube.com/shorts/x', 'test', ?)",
      )
        .bind(`mpost_cap${String(i).padStart(9, "0")}`, id, daysAgo(300))
        .run();
    }
    const first = await runStorageCleanup(env, { trigger: "schedule" });
    expect(first.candidates.filter((c) => c.deletedAt)).toHaveLength(25);
    expect(first.deferred).toBeGreaterThanOrEqual(2);
    const second = await runStorageCleanup(env, { trigger: "schedule" });
    expect(second.deferred).toBe(0);
    await setMode("dry-run");
  });
});
