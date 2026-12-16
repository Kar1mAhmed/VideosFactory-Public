// Voiceovers and videos: registered by Claude through MCP (with the caption and source rules
// that make add_video refuse), uploaded through signed links, then read and changed in the dashboard.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { blockedRequests } from "../helpers/fetch-mock";
import { linksIn, mp3Bytes, pngBytes } from "../helpers/files";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { longDoc, uploadPackage } from "../helpers/packages";
import { seedProject } from "../helpers/seed";
import { shapeOf, stable, stableText } from "../helpers/stable";

let member = "";

beforeAll(async () => {
  await signIn("admin");
  member = await signIn("member");
});

const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts, one octopus.", hashtags: ["Shorts", "octopus"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts, really.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "The octopus has three.", hashtags: ["octopus"] },
};

const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0, 109, 112, 52, 50, 105, 115, 111, 109]);

async function savedSource(projectId: string): Promise<string> {
  const reply = await mcpOk("save_video_source", { project: projectId, title: "Media source" });
  await uploadPackage(linksIn(reply)[0], [
    { path: "remotion/src/media/SOURCE.md", content: longDoc("Media source") },
    { path: "remotion/src/media/Main.tsx", content: "export const Main = () => null;\n" },
  ]);
  return idsIn(reply, "src")[0];
}

/** The status a video was published from (a column no response carries). */
const publishedFrom = async (videoId: string) =>
  (await env.DB.prepare("SELECT published_from FROM videos WHERE id = ?").bind(videoId).first<{ published_from: string | null }>())?.published_from;

async function approvedScript(projectId: string): Promise<string> {
  const [id] = idsIn(await mcpOk("add_scripts", { project: projectId, scripts: [{ title: "Hearts", body: "Octopuses have three hearts." }] }), "scr");
  await apiOk("POST", `/api/scripts/${id}/status`, { cookie: member, body: { status: "approved" } });
  return id;
}

describe("voiceovers", () => {
  it("registers a take, uploads its audio once, and lists it", async () => {
    const project = await seedProject({ name: "Voice project" });
    const reply = await mcpOk("add_voiceover", {
      project: str(project.id),
      title: "Hearts take 3",
      script: "[calm] Octopuses have three hearts.",
      voice_id: "abc123",
      voice_name: "Narrator",
      model: "eleven_v4",
      duration_ms: 4200,
    });
    expect(stableText(reply)).toMatchInlineSnapshot(`
      "Registered voiceover \`<vo-id>\` for Voice project. Upload the audio (MP3, WAV, OGG, M4A, AAC or FLAC, up to 40 MB):

      \`\`\`bash
      curl -fsS -X PUT -H "Content-Type: audio/mpeg" --data-binary @"path/to/voiceover.mp3" "https://videos.test/api/dl/voiceovers/<vo-id>?exp=<exp>&sig=<sig>"
      \`\`\`

      Pass \`<vo-id>\` as \`voiceover\` when you call add_video."
    `);
    const [put] = linksIn(reply);
    const id = idsIn(reply, "vo")[0];
    const upload = await api("PUT", put, { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    expect(upload.status).toBe(200);
    expect(upload.json).toMatchObject({ ok: true, size: mp3Bytes().byteLength });
    expect((await api("PUT", put, { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } })).json).toEqual({
      error: "This already has its file. Register a new one instead of replacing it.",
    });

    const view = obj((await apiOk("GET", `/api/voiceovers/${id}`, { cookie: member })).voiceover);
    expect(stable(view)).toMatchInlineSnapshot(`
      {
        "createdAt": "<time>",
        "createdByAvatarUrl": null,
        "createdByName": "Claude (Test session)",
        "durationMs": 4200,
        "hasFile": true,
        "hasWords": false,
        "id": "<vo-id>",
        "jobAccount": null,
        "jobError": "",
        "jobStatus": null,
        "language": "en",
        "model": "eleven_v4",
        "notes": "",
        "projectId": "<prj-id>",
        "projectName": "Voice project",
        "provider": "",
        "script": "[calm] Octopuses have three hearts.",
        "scriptId": null,
        "settings": {},
        "size": 20,
        "title": "Hearts take 3",
        "videoId": null,
        "videoTitle": null,
        "voiceId": "abc123",
        "voiceName": "Narrator",
      }
    `);
    expect((await api("GET", `/api/voiceovers/${id}/file`, { cookie: member })).bytes).toEqual(mp3Bytes());
    expect(stableText(await mcpOk("list_voiceovers", { project: str(project.id) }))).toMatchInlineSnapshot(`
      "1 voiceover.

      - \`<vo-id>\` **Hearts take 3** (Voice project, 0:04, voice Narrator, eleven_v4, <date>): [calm] Octopuses have three hearts."
    `);
    const list = arr((await apiOk("GET", `/api/voiceovers?project=${str(project.id)}`, { cookie: member })).voiceovers);
    expect(list.map((v) => obj(v).id)).toEqual([id]);
  });

  it("refuses a take without a script or from a script that is not approved", async () => {
    const project = await seedProject({ settings: { requireScriptApproval: true } });
    expect(await mcpCall("add_voiceover", { project: str(project.id), title: "x", script: " " })).toMatchObject({
      isError: true,
      text: "Include the script that was sent to the voice, with its tags.",
    });
    const [scriptId] = idsIn(await mcpOk("add_scripts", { project: str(project.id), scripts: [{ title: "Unapproved", body: "Not yet." }] }), "scr");
    expect(await mcpCall("add_voiceover", { project: str(project.id), title: "x", script: "y", script_id: scriptId })).toMatchObject({
      isError: true,
      text: `The script "Unapproved" is waiting for a person's review. Only approved scripts are produced.`,
    });
  });

  it("updates and archives a take", async () => {
    const project = await seedProject();
    const id = idsIn(await mcpOk("add_voiceover", { project: str(project.id), title: "Patch take", script: "Text." }), "vo")[0];
    const updated = obj((await apiOk("PATCH", `/api/voiceovers/${id}`, { cookie: member, body: { title: "Renamed take", notes: "Good" } })).voiceover);
    expect(updated).toMatchObject({ title: "Renamed take", notes: "Good" });
    expect(await apiOk("DELETE", `/api/voiceovers/${id}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/voiceovers/${id}`, { cookie: member })).status).toBe(404);
  });

  it("lists the local voices, and refuses to generate without a Modal account (no outside call)", async () => {
    const voices = await apiOk("GET", "/api/voiceovers/voices", { cookie: member });
    expect(stable(voices)).toMatchInlineSnapshot(`
      {
        "defaults": {
          "de": "de-d",
          "en": "en-f",
        },
        "voices": [
          {
            "engine": "chatterbox-turbo",
            "id": "en-f",
            "label": "English F: warm, lively narrator",
            "language": "en",
            "ref": "voice_F.wav",
            "styleNotes": false,
            "tags": [
              "[laugh]",
              "[chuckle]",
              "[sigh]",
              "[gasp]",
            ],
          },
          {
            "engine": "voxcpm2",
            "id": "en-d",
            "label": "English D: calm, steady documentary narrator",
            "language": "en",
            "ref": "voice_D.wav",
            "styleNotes": true,
            "tags": [],
          },
          {
            "engine": "ming",
            "id": "de-d",
            "label": "German D: clear male narrator",
            "language": "de",
            "ref": "ref_de.wav",
            "styleNotes": false,
            "tags": [],
          },
          {
            "engine": "qwen3-customvoice",
            "id": "de-l",
            "label": "German L: energetic male presenter (Ryan)",
            "language": "de",
            "ref": "",
            "styleNotes": true,
            "tags": [],
          },
        ],
      }
    `);
    const project = await seedProject();
    const res = await api("POST", "/api/voiceovers/generate", { cookie: member, body: { project: str(project.id), title: "Gen", text: "Hello there." } });
    expect(res.status).toBe(503);
    expect(res.json).toEqual({ error: "No Modal account is set up. An admin adds one on Settings, Configuration (service Modal)." });
    expect(await mcpCall("generate_voiceover", { project: str(project.id), title: "Gen", text: "Hello." })).toMatchObject({
      isError: true,
      text: "No Modal account is set up. An admin adds one on Settings, Configuration (service Modal).",
    });
    expect(blockedRequests()).toEqual([]);
  });
});

describe("videos", () => {
  it("refuses review without captions for every platform, then without a source", async () => {
    const project = await seedProject();
    const noCaptions = await mcpCall("add_video", { project: str(project.id), title: "No captions" });
    expect(noCaptions.isError).toBe(true);
    expect(noCaptions.text).toMatchInlineSnapshot(
      `"A video goes to review only with its captions written. Missing: YouTube, TikTok, Instagram, Facebook. Pass \`captions\` (read the skill \`platform-captions\` first). Write captions for every platform the project posts to, in the project's language, with \`captions\` on add_video or update_video: \`{ youtube: {title, text, hashtags}, tiktok: {text, hashtags}, instagram: {text, hashtags}, facebook: {title, text, hashtags} }\` (hashtags without #). A video cannot go to review without a caption for each platform the project has an account on (all four while it has none yet). Each platform gets its own text, written for how people find and watch there; never paste the script, and never the same text on every platform. YouTube: a searchable title of at most 100 characters that names the subject (the hook, not clickbait), a first description line that repeats the search words in other wording, 1-3 sentences, then 3 hashtags including Shorts; the description is counted in UTF-8 bytes, 5,000 at most, so Arabic text fits about half as many letters; no < or >. TikTok: one or two short lines with the words people would search, that make them watch to the end, 3-4 hashtags (2,200 characters). Instagram: a first line that works alone (the rest is folded after about 125 characters) with the search words in it, then 1-2 lines, 3 hashtags (5 at most since December 2025). Facebook: a short title and 1-2 sentences, up to 3 hashtags. Use the channel name from Channel identity, never the project name. Mix broad and specific hashtags, and vary them between videos: identical captions read as spam. How to write each one well is in the skill \`platform-captions\` (Titles and captions). A person reviews and may edit them before posting."`,
    );
    const partial = await mcpCall("add_video", { project: str(project.id), title: "Partial", captions: { youtube: CAPTIONS.youtube } });
    expect(partial.text).toMatch(/^A video goes to review only with its captions written\. Missing: TikTok, Instagram, Facebook\./);
    const noSource = await mcpCall("add_video", { project: str(project.id), title: "No source", captions: CAPTIONS });
    expect(noSource).toMatchObject({
      isError: true,
      text: "A video goes to review only with its source saved, because the MP4 may be removed later and the source is what remains. Call save_video_source, run its command, then pass the source id as `source`. (A work in progress can be registered with status draft without one.)",
    });
    const badCaption = await mcpCall("add_video", {
      project: str(project.id),
      title: "Bad caption",
      status: "draft",
      captions: { youtube: { title: "x".repeat(150), text: "y" } },
    });
    expect(badCaption.isError).toBe(true);
    expect(badCaption.text).toMatch(/^Fix the captions: YouTube: /);
  });

  it("refuses a source from another project", async () => {
    const one = await seedProject();
    const two = await seedProject();
    const source = await savedSource(str(one.id));
    expect(await mcpCall("add_video", { project: str(two.id), title: "Wrong source", captions: CAPTIONS, source })).toMatchObject({
      isError: true,
      text: "That source belongs to another project.",
    });
  });

  it("registers a video for review, uploads file and poster, marks its script produced, and serves it", async () => {
    const project = await seedProject({ name: "Video project" });
    const projectId = str(project.id);
    const source = await savedSource(projectId);
    const scriptId = await approvedScript(projectId);
    const reply = await mcpOk("add_video", {
      project: projectId,
      title: "Octopus hearts",
      description: "Three hearts",
      script: "Octopuses have three hearts.",
      duration_ms: 31000,
      width: 1080,
      height: 1920,
      fps: 30,
      captions: CAPTIONS,
      source,
      script_id: scriptId,
      sounds: ["paper-whoosh"],
    });
    await expect(stableText(reply)).toMatchFileSnapshot("__snapshots__/add_video.md");
    const videoId = idsIn(reply, "vid")[0];
    const [filePut, posterPut, previewPut] = linksIn(reply);
    expect(filePut).toMatch(/^\/api\/dl\/videos\/vid_[a-z0-9]{14}\?exp=/);
    expect(posterPut).toMatch(/\/poster\?exp=/);
    expect(previewPut).toMatch(/\/preview\?exp=/);

    expect((await api("PUT", filePut, { body: MP4, headers: { "content-type": "video/mp4" } })).json).toMatchObject({ ok: true, size: MP4.byteLength });
    expect((await api("PUT", posterPut, { body: pngBytes(), headers: { "content-type": "image/png" } })).json).toEqual({ ok: true });
    expect(blockedRequests()).toEqual([]);

    const video = obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video);
    expect(stable(video)).toMatchInlineSnapshot(`
      {
        "captions": {
          "facebook": {
            "hashtags": [
              "octopus",
            ],
            "text": "The octopus has three.",
            "title": "Three hearts",
          },
          "instagram": {
            "hashtags": [
              "octopus",
            ],
            "text": "Three hearts, really.",
            "title": "",
          },
          "tiktok": {
            "hashtags": [
              "octopus",
            ],
            "text": "Three hearts?",
            "title": "",
          },
          "youtube": {
            "hashtags": [
              "Shorts",
              "octopus",
            ],
            "text": "Three hearts, one octopus.",
            "title": "Why octopuses have three hearts",
          },
        },
        "createdAt": "<time>",
        "createdByAvatarUrl": null,
        "createdByName": "Claude (Test session)",
        "description": "Three hearts",
        "durationMs": 31000,
        "fileRemovedAt": null,
        "fileRemovedReason": null,
        "fps": 30,
        "hasFile": true,
        "hasPoster": true,
        "hasPreview": false,
        "height": 1920,
        "id": "<vid-id>",
        "images": [],
        "notes": "",
        "platforms": [
          {
            "channels": [],
            "platform": "youtube",
            "state": "none",
          },
          {
            "channels": [],
            "platform": "tiktok",
            "state": "none",
          },
          {
            "channels": [],
            "platform": "instagram",
            "state": "none",
          },
          {
            "channels": [],
            "platform": "facebook",
            "state": "none",
          },
        ],
        "projectId": "<prj-id>",
        "projectName": "Video project",
        "publications": [],
        "script": "Octopuses have three hearts.",
        "scriptId": "<scr-id>",
        "size": 24,
        "sounds": [
          "paper-whoosh",
        ],
        "sourceId": "<src-id>",
        "sourceVersion": 1,
        "status": "review",
        "styleName": "Base style",
        "styleVersion": 1,
        "title": "Octopus hearts",
        "updatedAt": "<time>",
        "voiceoverId": null,
        "width": 1080,
      }
    `);
    expect((await api("GET", `/api/videos/${videoId}/file`, { cookie: member })).bytes).toEqual(MP4);
    expect((await api("GET", `/api/videos/${videoId}/poster`, { cookie: member })).status).toBe(200);
    const tab = await apiOk("GET", `/api/projects/${projectId}/scripts`, { cookie: member });
    expect(obj(arr(tab.scripts)[0])).toMatchObject({ status: "produced", video: { id: videoId } });

    const checks = arr((await apiOk("GET", `/api/videos/${videoId}/checks`, { cookie: member })).checks);
    expect(shapeOf(checks[0])).toMatchInlineSnapshot(`
      {
        "acknowledgedAt": "null",
        "acknowledgedBy": "null",
        "checkedAt": "string",
        "findings": [
          {
            "level": "string",
            "message": "string",
            "rule": "string",
            "source": "string",
          },
        ],
        "platform": "string",
        "verdict": "string",
      }
    `);

    expect(stableText(await mcpOk("get_video", { video: videoId }))).toMatchInlineSnapshot(`
      "# Octopus hearts

      - Video id: \`<vid-id>\`
      - Project: Video project (\`<prj-id>\`)
      - Status: review
      - Length: 0:31, 1080 x 1920
      - Style: Base style v1
      - Sounds: \`paper-whoosh\`
      - Made <date> by Claude (Test session)
      - Source: \`<src-id>\` v1 (open it with get_video_source)
      - File (link works for two hours): https://videos.test/api/dl/videos/<vid-id>?exp=<exp>&sig=<sig>

      ## Where it is posted

      - YouTube: Not posted
      - TikTok: Not posted
      - Instagram: Not posted
      - Facebook: Not posted

      ## Description

      Three hearts

      ## Script

      Octopuses have three hearts."
    `);
    expect(stableText(await mcpOk("list_videos", { project: projectId }))).toMatchInlineSnapshot(`
      "1 video.

      - \`<vid-id>\` **Octopus hearts** (Video project, review, 0:31, <date>, source \`<src-id>\` v1): Three hearts"
    `);
    expect(await mcpOk("get_video_upload_links", { video: videoId })).toBe(
      `Video \`${videoId}\` already has its file. To overwrite it with a new render, call replace_video_file.`,
    );
  });

  it("lets a session move a draft to review only with captions and a source; approving is a person's", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const reply = await mcpOk("add_video", { project: projectId, title: "Draft video", status: "draft" });
    const videoId = idsIn(reply, "vid")[0];
    expect(await mcpCall("update_video", { video: videoId, status: "approved" })).toMatchObject({
      isError: true,
      text: "A session can set a video to draft or review. A person approves it in the dashboard, and it turns published by itself once it is posted on a platform.",
    });
    expect(await mcpCall("update_video", { video: videoId })).toMatchObject({ isError: true, text: "Say what to change." });
    expect((await mcpCall("update_video", { video: videoId, status: "review" })).text).toMatch(/^A video goes to review only with its captions written\./);
    const source = await savedSource(projectId);
    expect(stableText(await mcpOk("update_video", { video: videoId, status: "review", captions: CAPTIONS, source }))).toMatchInlineSnapshot(
      `"Saved \`<vid-id>\`: Draft video (review), source \`<src-id>\` v1."`,
    );

    const approved = obj((await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "approved" } })).video);
    expect(approved.status).toBe("approved");
    const published = await api("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "published" } });
    expect(published.status).toBe(400);
    expect(published.json).toEqual({
      error: "Published follows the platforms: a video is published once it is posted. Post it from Publishing, or record where it was posted by hand.",
    });
  });

  it("records and removes a post made by hand", async () => {
    const project = await seedProject();
    const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Hand posted", status: "draft" }), "vid")[0];
    const posted = obj(
      (
        await apiOk("POST", `/api/videos/${videoId}/manual-posts`, {
          cookie: member,
          body: { platform: "tiktok", url: "https://www.tiktok.com/@chan/video/123" },
        })
      ).video,
    );
    expect(stable(posted)).toMatchObject({ status: "published" });
    expect(stable(arr(posted.platforms))).toMatchInlineSnapshot(`
      [
        {
          "channels": [],
          "platform": "youtube",
          "state": "none",
        },
        {
          "channels": [
            {
              "accountId": null,
              "accountName": "Posted by hand",
              "at": "<time>",
              "error": "",
              "manualId": "<mpost-id>",
              "privacy": null,
              "publicationId": null,
              "retryCount": 0,
              "state": "posted",
              "url": "https://www.tiktok.com/@chan/video/123",
              "views": null,
            },
          ],
          "platform": "tiktok",
          "state": "posted",
        },
        {
          "channels": [],
          "platform": "instagram",
          "state": "none",
        },
        {
          "channels": [],
          "platform": "facebook",
          "state": "none",
        },
      ]
    `);
    const wrong = await api("POST", `/api/videos/${videoId}/manual-posts`, { cookie: member, body: { platform: "myspace" } });
    expect(wrong.status).toBe(400);
    const tiktok = (video: JsonObject) => obj(arr(video.platforms).find((p) => obj(p).platform === "tiktok"));
    const postId = str(obj(arr(tiktok(posted).channels)[0]).manualId);
    const removed = obj((await apiOk("DELETE", `/api/manual-posts/${postId}`, { cookie: member })).video);
    expect(tiktok(removed)).toMatchObject({ state: "none", channels: [] });
    // Live nowhere again: back to the draft it was, never to an approval nobody gave.
    expect(removed.status).toBe("draft");
    expect(await publishedFrom(videoId)).toBeNull();
  });

  describe("the status before a post recorded by hand", () => {
    const recordAndRemove = async (videoId: string) => {
      const posted = obj(
        (await apiOk("POST", `/api/videos/${videoId}/manual-posts`, { cookie: member, body: { platform: "youtube", url: "https://youtube.com/shorts/x1" } }))
          .video,
      );
      expect(posted.status).toBe("published");
      const manualId = str(obj(arr(obj(arr(posted.platforms).find((p) => obj(p).platform === "youtube")).channels)[0]).manualId);
      return { manualId, remove: async () => obj((await apiOk("DELETE", `/api/manual-posts/${manualId}`, { cookie: member })).video) };
    };

    it("puts a video in review back in review, and never shows the column", async () => {
      const project = await seedProject();
      const projectId = str(project.id);
      const source = await savedSource(projectId);
      const videoId = idsIn(await mcpOk("add_video", { project: projectId, title: "In review", captions: CAPTIONS, source }), "vid")[0];
      const { remove } = await recordAndRemove(videoId);
      expect(await publishedFrom(videoId)).toBe("review");
      const video = obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video);
      expect(Object.keys(video)).not.toContain("publishedFrom");
      expect(JSON.stringify(video)).not.toContain("published_from");
      expect(await mcpOk("get_video", { video: videoId })).not.toMatch(/published.?from/i);
      expect((await remove()).status).toBe("review");
      expect(await publishedFrom(videoId)).toBeNull();
    });

    it("puts an approved video back to approved", async () => {
      const project = await seedProject();
      const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Approved", status: "draft" }), "vid")[0];
      await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "approved" } });
      const { remove } = await recordAndRemove(videoId);
      expect(await publishedFrom(videoId)).toBe("approved");
      expect((await remove()).status).toBe("approved");
    });

    it("keeps the status it came from while a second post is recorded and one is removed", async () => {
      const project = await seedProject();
      const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Two posts", status: "draft" }), "vid")[0];
      const first = await recordAndRemove(videoId);
      await apiOk("POST", `/api/videos/${videoId}/manual-posts`, { cookie: member, body: { platform: "tiktok" } });
      // Still live on TikTok: stays published, still remembers the draft.
      expect((await first.remove()).status).toBe("published");
      expect(await publishedFrom(videoId)).toBe("draft");
    });

    it("puts a video published before the column existed back to approved", async () => {
      const project = await seedProject();
      const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Old post", status: "draft" }), "vid")[0];
      const { remove } = await recordAndRemove(videoId);
      // As migration 0028 leaves a video that was published before it.
      await env.DB.prepare("UPDATE videos SET published_from = NULL WHERE id = ?").bind(videoId).run();
      expect((await remove()).status).toBe("approved");
    });

    it("forgets the status it came from when a person sets the status", async () => {
      const project = await seedProject();
      const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Edited", status: "draft" }), "vid")[0];
      const { manualId } = await recordAndRemove(videoId);
      // An edit that keeps it published keeps what it came from.
      await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { title: "Edited again" } });
      expect(await publishedFrom(videoId)).toBe("draft");
      // A published video with no recorded post (marked by hand before posts were recorded) can be moved by a person.
      await env.DB.prepare("DELETE FROM manual_posts WHERE id = ?").bind(manualId).run();
      await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "review" } });
      expect(await publishedFrom(videoId)).toBeNull();
    });
  });

  it("removes a published video's file but keeps its preview, poster and source", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const source = await savedSource(projectId);
    const reply = await mcpOk("add_video", { project: projectId, title: "Space saver", captions: CAPTIONS, source });
    const videoId = idsIn(reply, "vid")[0];
    const [filePut, , previewPut] = linksIn(reply);
    await apiOk("PUT", filePut, { body: MP4, headers: { "content-type": "video/mp4" } });
    const preview = await api("PUT", previewPut, { body: MP4, headers: { "content-type": "video/mp4" } });
    expect(preview.json).toMatchObject({ ok: true });

    const notYet = await api("POST", `/api/videos/${videoId}/remove-file`, { cookie: member });
    expect(notYet.status).toBe(409);
    expect(notYet.json).toEqual({ error: "Only a published video's file can be removed. Publish it first." });
    await apiOk("POST", `/api/videos/${videoId}/manual-posts`, { cookie: member, body: { platform: "youtube", url: "https://youtube.com/shorts/abc" } });
    const removed = obj((await apiOk("POST", `/api/videos/${videoId}/remove-file`, { cookie: member })).video);
    expect(removed).toMatchObject({ hasFile: false, hasPreview: true, sourceId: source });
    expect(removed.fileRemovedAt).toEqual(expect.stringMatching(/^\d{4}-/));
    // The preview copy now plays in place of the removed file.
    expect((await api("GET", `/api/videos/${videoId}/file`, { cookie: member })).bytes).toEqual(MP4);
  });

  it("replaces a video's file in place: same id, old objects deleted, details updated, logged", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const source = await savedSource(projectId);
    const reply = await mcpOk("add_video", { project: projectId, title: "Parking bay", captions: CAPTIONS, source, duration_ms: 30000 });
    const videoId = idsIn(reply, "vid")[0];
    const [filePut, posterPut, previewPut] = linksIn(reply);
    await apiOk("PUT", filePut, { body: MP4, headers: { "content-type": "video/mp4" } });
    await apiOk("PUT", posterPut, { body: pngBytes(), headers: { "content-type": "image/png" } });
    await apiOk("PUT", previewPut, { body: MP4, headers: { "content-type": "video/mp4" } });
    const stored = async () => (await env.ASSETS_BUCKET.list()).objects.map((o) => o.key).filter((k) => k.includes(videoId));
    const before = await stored();
    expect(before).toHaveLength(3);
    const firstUpdatedAt = str(obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video).updatedAt);

    // get_video_upload_links now points at the replace tool.
    expect((await mcpOk("get_video_upload_links", { video: videoId })).includes("replace_video_file")).toBe(true);
    const noReason = await mcpCall("replace_video_file", { video: videoId });
    expect(noReason.isError).toBe(true);

    const replace = await mcpOk("replace_video_file", {
      video: videoId,
      reason: "Voiceover re-recorded with a faster hook",
      duration_ms: 28000,
      notes: "Take 2 of the voiceover",
    });
    expect(idsIn(replace, "vid")[0]).toBe(videoId);
    const [newFilePut, newPosterPut] = linksIn(replace);
    expect(newFilePut).toMatch(new RegExp(`/api/dl/videos/${videoId}/replace\\?exp=`));
    // The old file still plays until the new one lands.
    expect((await api("GET", `/api/videos/${videoId}/file`, { cookie: member })).bytes).toEqual(MP4);

    const MP4_V2 = new Uint8Array([...MP4, 1, 2, 3, 4]);
    expect((await api("PUT", newFilePut, { body: MP4_V2, headers: { "content-type": "video/mp4" } })).json).toEqual({ ok: true, size: MP4_V2.byteLength });
    const after = await stored();
    expect(after).toHaveLength(1);
    expect(before).not.toContain(after[0]);
    const replaced = obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video);
    expect(replaced).toMatchObject({
      id: videoId,
      hasFile: true,
      hasPoster: false,
      hasPreview: false,
      durationMs: 28000,
      notes: "Take 2 of the voiceover",
      status: "review",
    });
    expect(str(replaced.updatedAt) >= firstUpdatedAt).toBe(true);
    expect((await api("GET", `/api/videos/${videoId}/file`, { cookie: member })).bytes).toEqual(MP4_V2);
    await apiOk("PUT", newPosterPut, { body: pngBytes(), headers: { "content-type": "image/png" } });
    expect(obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video).hasPoster).toBe(true);

    const summaries = arr((await apiOk("GET", `/api/activity?project=${projectId}`, { cookie: member })).activity).map((a) => str(obj(a).summary));
    expect(summaries).toContain("Replacing the file of Parking bay: Voiceover re-recorded with a faster hook");
    expect(summaries.some((s) => s.startsWith("Replaced the file of Parking bay with the new upload"))).toBe(true);

    // Once it is posted anywhere, the file stays: a post cannot be changed from here.
    await apiOk("POST", `/api/videos/${videoId}/manual-posts`, { cookie: member, body: { platform: "youtube", url: "https://youtube.com/shorts/abc" } });
    const refused = await mcpCall("replace_video_file", { video: videoId, reason: "Too late" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("already posted on a platform");
    const lateUpload = await api("PUT", newFilePut, { body: MP4, headers: { "content-type": "video/mp4" } });
    expect(lateUpload.status).toBe(409);
  });

  it("lists videos with their publish state, and archives one", async () => {
    const project = await seedProject();
    const videoId = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Listed video", status: "draft" }), "vid")[0];
    const list = arr((await apiOk("GET", `/api/videos?project=${str(project.id)}`, { cookie: member })).videos);
    expect(list).toHaveLength(1);
    expect(Object.keys(obj(list[0])).sort()).toMatchInlineSnapshot(`
      [
        "captions",
        "createdAt",
        "createdByAvatarUrl",
        "createdByName",
        "description",
        "durationMs",
        "fileRemovedAt",
        "fileRemovedReason",
        "fps",
        "hasFile",
        "hasPoster",
        "hasPreview",
        "height",
        "id",
        "images",
        "notes",
        "platforms",
        "projectId",
        "projectName",
        "publications",
        "script",
        "scriptId",
        "size",
        "sounds",
        "sourceId",
        "sourceVersion",
        "status",
        "styleName",
        "styleVersion",
        "title",
        "updatedAt",
        "voiceoverId",
        "width",
      ]
    `);
    expect(await apiOk("DELETE", `/api/videos/${videoId}`, { cookie: member })).toEqual({ ok: true });
    expect(arr((await apiOk("GET", `/api/videos?project=${str(project.id)}`, { cookie: member })).videos)).toHaveLength(0);
  });
});
