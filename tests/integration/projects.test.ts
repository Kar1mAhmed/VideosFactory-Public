import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { seedProject, seedStyle } from "../helpers/seed";
import { shapeOf, stable, stableText } from "../helpers/stable";

let admin = "";
let member = "";
let styleId = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  styleId = await seedStyle("Projects base");
});

describe("creating projects", () => {
  it("creates a project on its own copy of a library style, owned by its creator", async () => {
    const res = await apiOk("POST", "/api/projects", {
      cookie: member,
      body: {
        name: "Curious Science",
        description: "Short science facts for curious teens.",
        language: "ar",
        styleId,
        settings: { videoLengthSec: 45, pillars: ["space", "space", "animals"] },
      },
    });
    const project = obj(res.project);
    expect(stable(project)).toMatchInlineSnapshot(
      { color: expect.stringMatching(/^(lilac|mint|sun|coral|sky)$/) },
      `
      {
        "branding": {
          "bio": "",
          "channelName": "",
          "colors": [],
          "description": "",
          "files": [],
          "fonts": [],
          "handles": {},
          "logoConcept": "",
          "notes": "",
          "tagline": "",
        },
        "color": StringMatching /\\^\\(lilac\\|mint\\|sun\\|coral\\|sky\\)\\$/,
        "createdAt": "<time>",
        "createdByName": "Max Member",
        "customInstructions": "",
        "description": "Short science facts for curious teens.",
        "id": "<prj-id>",
        "language": "ar",
        "name": "Curious Science",
        "ownerId": "<usr-id>",
        "ownerName": "Max Member",
        "settings": {
          "audience": "",
          "concept": "",
          "localVoice": "",
          "pillars": [
            "space",
            "animals",
          ],
          "postsPerDay": 1,
          "requireScriptApproval": false,
          "tone": "",
          "videoLengthSec": 45,
          "visuals": "auto",
          "voiceDirection": "",
          "voiceId": "",
          "voiceKeyId": "",
          "voiceModel": "eleven_v4",
          "voiceName": "",
          "voiceProvider": "modal",
          "voiceSimilarity": 0.75,
          "voiceStability": 0.5,
          "youtubeCategory": "22",
        },
        "slug": "curious-science",
        "status": "draft",
        "styleId": "<sty-id>",
        "updatedAt": "<time>",
      }
    `,
    );
    expect(project.styleId).not.toBe(styleId);
  });

  it("makes a readable slug from an Arabic name, and a unique one on a clash", async () => {
    const a = obj((await apiOk("POST", "/api/projects", { cookie: admin, body: { name: "حمص حيوانات", styleId } })).project);
    const b = obj((await apiOk("POST", "/api/projects", { cookie: admin, body: { name: "حمص حيوانات", styleId } })).project);
    expect(a.slug).toBe("hms-hywanat");
    expect(str(b.slug)).toMatch(/^hms-hywanat-[a-z0-9]{4}$/);
  });

  it.each([
    [{ styleId: "x" }, 400, "Give the project a name."],
    [{ name: "No style" }, 400, "Pick a style for the project."],
    [{ name: "Unknown style", styleId: "sty_doesnotexist00" }, 404, null],
  ])("refuses %j", async (body, status, error) => {
    const res = await api("POST", "/api/projects", { cookie: admin, body });
    expect(res.status).toBe(status);
    if (error) expect(res.json).toEqual({ error });
  });

  it("refuses a project's own style as the base", async () => {
    const project = await seedProject();
    const res = await api("POST", "/api/projects", { cookie: admin, body: { name: "From a project style", styleId: project.styleId } });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "Pick a style from the library." });
  });
});

describe("reading projects", () => {
  it("lists projects newest first with their style", async () => {
    const project = await seedProject({ name: "Listed project" });
    const list = arr((await apiOk("GET", "/api/projects", { cookie: member })).projects);
    const first = obj(list[0]);
    expect(first.id).toBe(project.id);
    expect(first).toMatchObject({ styleName: "Base style", styleVersion: 1 });
    expect(Object.keys(first).sort()).toMatchInlineSnapshot(`
      [
        "branding",
        "color",
        "createdAt",
        "createdByName",
        "customInstructions",
        "description",
        "id",
        "language",
        "name",
        "ownerId",
        "ownerName",
        "settings",
        "slug",
        "status",
        "styleCover",
        "styleId",
        "styleName",
        "styleTokens",
        "styleVersion",
        "updatedAt",
      ]
    `);
  });

  it("gets one project by id or slug, with its setup checklist and style", async () => {
    const project = await seedProject({ name: "Detail project" });
    const byId = await apiOk("GET", `/api/projects/${str(project.id)}`, { cookie: member });
    const bySlug = await apiOk("GET", `/api/projects/${str(project.slug)}`, { cookie: member });
    expect(bySlug).toEqual(byId);
    expect(stable({ ...byId, project: shapeOf(byId.project) })).toMatchInlineSnapshot(`
      {
        "project": {
          "branding": {
            "bio": "string",
            "channelName": "string",
            "colors": [],
            "description": "string",
            "files": [],
            "fonts": [],
            "handles": {},
            "logoConcept": "string",
            "notes": "string",
            "tagline": "string",
          },
          "color": "string",
          "createdAt": "string",
          "createdByName": "string",
          "customInstructions": "string",
          "description": "string",
          "id": "string",
          "language": "string",
          "name": "string",
          "ownerId": "string",
          "ownerName": "string",
          "settings": {
            "audience": "string",
            "concept": "string",
            "localVoice": "string",
            "pillars": [],
            "postsPerDay": "number",
            "requireScriptApproval": "boolean",
            "tone": "string",
            "videoLengthSec": "number",
            "visuals": "string",
            "voiceDirection": "string",
            "voiceId": "string",
            "voiceKeyId": "string",
            "voiceModel": "string",
            "voiceName": "string",
            "voiceProvider": "string",
            "voiceSimilarity": "number",
            "voiceStability": "number",
            "youtubeCategory": "string",
          },
          "slug": "string",
          "status": "string",
          "styleId": "string",
          "updatedAt": "string",
        },
        "scriptsToReview": 0,
        "setup": {
          "done": 2,
          "items": [
            {
              "done": false,
              "hint": "One sentence people here read in the projects list.",
              "key": "description",
              "label": "One-line description",
            },
            {
              "done": false,
              "hint": "The idea of the channel: what it is, why someone watches, what makes it different.",
              "key": "concept",
              "label": "Channel concept",
            },
            {
              "done": false,
              "hint": "Who watches: age, country, what they already know, where they watch.",
              "key": "audience",
              "label": "Audience",
            },
            {
              "done": false,
              "hint": "How it sounds: a few adjectives and one thing it never sounds like.",
              "key": "tone",
              "label": "Tone",
            },
            {
              "done": false,
              "hint": "Three to eight kinds of video the channel keeps making.",
              "key": "pillars",
              "label": "Recurring topics",
            },
            {
              "done": false,
              "hint": "The rules for every video: format, hook, closing, what never to do.",
              "key": "instructions",
              "label": "Project instructions",
            },
            {
              "done": true,
              "hint": "This project uses the team's own voice models; pick a voice on the Voice tab or keep the default.",
              "key": "voice",
              "label": "Voice",
            },
            {
              "done": false,
              "hint": "How the voice should perform: pace, energy, dialect.",
              "key": "voiceDirection",
              "label": "Voice direction",
            },
            {
              "done": true,
              "hint": "The person responsible for the channel.",
              "key": "owner",
              "label": "Owner",
            },
            {
              "done": false,
              "hint": "The name viewers see on every platform. It can differ from the project name. Claude proposes options with the social-branding skill.",
              "key": "channelName",
              "label": "Channel name",
            },
            {
              "done": false,
              "hint": "One handle that is free on every platform, plus a short bio that fits TikTok (80) and Instagram (150 characters).",
              "key": "handles",
              "label": "Handles and bio",
            },
            {
              "done": false,
              "hint": "A logo or profile picture file on the Branding tab.",
              "key": "logo",
              "label": "Logo",
            },
          ],
          "total": 12,
        },
        "style": {
          "id": "<sty-id>",
          "name": "Base style",
          "origin": {
            "current_version": 2,
            "id": "<sty-id>",
            "name": "Base style",
          },
          "originVersion": 2,
          "version": 1,
        },
      }
    `);
  });

  it("answers 404 for an unknown project", async () => {
    const res = await api("GET", "/api/projects/nope", { cookie: member });
    expect(res.status).toBe(404);
    expect(res.json).toEqual({ error: "That project does not exist." });
  });
});

describe("changing projects", () => {
  it("patches fields, records what changed in the history, and restores an earlier state", async () => {
    const project = await seedProject({ name: "Patch me" });
    const id = str(project.id);
    const patched = await apiOk("PATCH", `/api/projects/${id}`, {
      cookie: member,
      body: { name: "Patched", status: "active", settings: { tone: "warm, curious" }, branding: { channelName: "Patchy" } },
    });
    expect(obj(patched.project)).toMatchObject({ name: "Patched", status: "active", settings: expect.objectContaining({ tone: "warm, curious" }) });
    expect(obj(obj(patched.project).branding).channelName).toBe("Patchy");
    expect(obj(patched.setup)).toMatchObject({ total: 12 });

    const unchanged = await apiOk("PATCH", `/api/projects/${id}`, { cookie: member, body: { status: "not-a-status" } });
    expect(obj(unchanged.project).status).toBe("active");

    const history = arr((await apiOk("GET", `/api/projects/${id}/history`, { cookie: member })).history);
    expect(history).toHaveLength(1);
    expect(stable(history[0])).toMatchInlineSnapshot(`
      {
        "at": "<time>",
        "byKind": "user",
        "byName": "Max Member",
        "changed": "name, status, channel name, tone",
        "id": "<ph-id>",
        "note": "",
      }
    `);

    const restored = await apiOk("POST", `/api/projects/${id}/restore`, { cookie: member, body: { historyId: obj(history[0]).id } });
    expect(obj(restored.project)).toMatchObject({ name: "Patch me", status: "draft" });
    const after = arr((await apiOk("GET", `/api/projects/${id}/history`, { cookie: member })).history);
    expect(after).toHaveLength(2);
    expect(str(obj(after[0]).note)).toMatch(/^Restored the project to how it was before the change of \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
  });

  it("keeps the Visuals setting: auto by default, a known value as sent, anything else as auto", async () => {
    const project = await seedProject({ name: "Visuals project" });
    const id = str(project.id);
    expect(obj(project.settings).visuals).toBe("auto");
    const set = await apiOk("PATCH", `/api/projects/${id}`, { cookie: member, body: { settings: { visuals: "code" } } });
    expect(obj(obj(set.project).settings).visuals).toBe("code");
    const kept = await apiOk("PATCH", `/api/projects/${id}`, { cookie: member, body: { settings: { tone: "dry" } } });
    expect(obj(obj(kept.project).settings).visuals).toBe("code");
    const unknown = await apiOk("PATCH", `/api/projects/${id}`, { cookie: member, body: { settings: { visuals: "photos" } } });
    expect(obj(obj(unknown.project).settings).visuals).toBe("auto");
    const history = arr((await apiOk("GET", `/api/projects/${id}/history`, { cookie: member })).history);
    expect(history.map((h) => obj(h).changed)).toEqual(["visuals", "tone", "visuals"]);
  });

  it("refuses an unknown history entry", async () => {
    const project = await seedProject();
    const res = await api("POST", `/api/projects/${str(project.id)}/restore`, { cookie: member, body: { historyId: "ph_nope" } });
    expect(res.status).toBe(404);
    expect(res.json).toEqual({ error: "That history entry does not exist for this project." });
  });

  it("refuses an owner who is not an active member", async () => {
    const project = await seedProject();
    const res = await api("PATCH", `/api/projects/${str(project.id)}`, { cookie: member, body: { ownerId: "usr_nobody" } });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: "That person cannot own a project: they are not an active member." });
  });

  it("moves a project onto a fresh copy of another library style", async () => {
    const project = await seedProject();
    const other = await seedStyle("Second style");
    const res = await apiOk("POST", `/api/projects/${str(project.id)}/style`, { cookie: member, body: { styleId: other } });
    const moved = obj(res.project);
    expect(moved.styleId).not.toBe(project.styleId);
    const detail = await apiOk("GET", `/api/projects/${str(project.id)}`, { cookie: member });
    expect(obj(detail.style)).toMatchObject({
      name: "Second style",
      version: 1,
      originVersion: 2, // version 2: the seed added its example frames
      origin: { id: other, name: "Second style", current_version: 2 },
    });
  });

  it("archives a project: it disappears and its slug is freed", async () => {
    const project = await seedProject({ name: "Archive me" });
    expect(await apiOk("DELETE", `/api/projects/${str(project.id)}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/projects/${str(project.id)}`, { cookie: member })).status).toBe(404);
    const list = arr((await apiOk("GET", "/api/projects", { cookie: member })).projects);
    expect(list.some((p) => obj(p).id === project.id)).toBe(false);
    const again = obj((await apiOk("POST", "/api/projects", { cookie: admin, body: { name: "Archive me", styleId } })).project);
    expect(again.slug).toBe(project.slug);
  });
});

describe("production brief", () => {
  it("returns the brief Claude reads, as Markdown", async () => {
    const project = await seedProject({
      name: "Brief project",
      description: "A project for the brief test.",
      customInstructions: "## Script writing\n\nShort lines.",
    });
    const res = await apiOk("GET", `/api/projects/${str(project.id)}/brief`, { cookie: member });
    const brief = str(res.brief);
    expect(brief.startsWith("# Production brief: Brief project\n")).toBe(true);
    await expect(stableText(brief)).toMatchFileSnapshot("__snapshots__/brief.md");
  });

  it("is a 404 for an unknown project", async () => {
    expect((await api("GET", "/api/projects/nope/brief", { cookie: member })).status).toBe(404);
  });
});
