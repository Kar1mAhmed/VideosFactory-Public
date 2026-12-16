// The sound library, through the API and through the MCP tools Claude uses. Its own file, so
// the library starts empty and the MCP listings are the same on every run.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { putSetting, removeSetting } from "../../src/worker/features/settings";
import { VOCABULARY_MAX_AGE_MS, forgetSoundVocabulary, soundVocabulary } from "../../src/worker/features/sounds/sounds.service";
import { signIn } from "../helpers/auth";
import { linksIn, mp3Bytes } from "../helpers/files";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { mcpCall, mcpOk } from "../helpers/mcp";
import { shapeOf, stable, stableText } from "../helpers/stable";

let admin = "";
let member = "";
// Read right after the two sounds below are added, before any test changes the library.
let overview = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  // Two sounds every test can rely on, added the way the dashboard adds them.
  for (const s of [
    {
      kind: "sfx",
      name: "Paper whoosh",
      description: "A quick paper swipe",
      category: "transitions",
      tags: ["whoosh", "paper"],
      durationMs: 600,
      source: "Freesound",
      license: "CC0",
    },
    {
      kind: "music",
      name: "Calm piano bed",
      description: "Soft piano loop",
      category: "beds",
      tags: ["piano", "calm"],
      durationMs: 61000,
      isLoop: true,
      source: "ElevenLabs",
      license: "Commercial use",
    },
  ]) {
    const stored = await apiOk("POST", "/api/sounds/upload", { cookie: member, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    await apiOk("POST", "/api/sounds", { cookie: member, body: { ...s, fileKey: stored.key } });
  }
  overview = await mcpOk("sound_library_overview");
});

describe("sound library through the API", () => {
  it("lists one kind at a time, with the library counts", async () => {
    const sfx = await apiOk("GET", "/api/sounds?kind=sfx", { cookie: member });
    expect(Object.keys(sfx).sort()).toMatchInlineSnapshot(`
      [
        "categories",
        "counts",
        "ready",
        "sounds",
        "total",
      ]
    `);
    expect(arr(sfx.sounds).map((s) => obj(s).name)).toContain("Paper whoosh");
    expect(stable(arr(sfx.sounds).find((s) => obj(s).name === "Paper whoosh"))).toMatchInlineSnapshot(`
      {
        "aiTrainingOk": false,
        "aliases": [],
        "bpm": null,
        "category": "transitions",
        "contentId": "",
        "contentType": "audio/mpeg",
        "createdAt": "<time>",
        "createdByName": "Max Member",
        "credit": "",
        "creditRequired": false,
        "description": "A quick paper swipe",
        "downloadDate": "",
        "durationMs": 600,
        "energyLowShare": null,
        "hasFile": true,
        "id": "<snd-id>",
        "isLoop": false,
        "kind": "sfx",
        "lastUsedAt": null,
        "library": "",
        "license": "CC0",
        "licenseUrl": "",
        "licenseVersion": "",
        "loudnessLufs": null,
        "name": "Paper whoosh",
        "notes": "",
        "onsetMs": null,
        "peakOffsetMs": null,
        "redistributable": false,
        "risk": "safe",
        "riskNote": "",
        "size": 20,
        "slug": "paper-whoosh",
        "source": "Freesound",
        "sourceUrl": "",
        "tags": [
          "whoosh",
          "paper",
        ],
        "updatedAt": "<time>",
        "useCount": 0,
        "useFor": "",
      }
    `);
    const music = await apiOk("GET", "/api/sounds?kind=music", { cookie: member });
    expect(arr(music.sounds).map((s) => obj(s).name)).toEqual(["Calm piano bed"]);
  });

  it("keeps the cached counts and totals right as sounds are added and archived", async () => {
    const list = async (q = "") => apiOk("GET", `/api/sounds?kind=sfx${q}`, { cookie: member });
    const before = await list();
    const n = Number(obj(before.counts).sfx);
    expect(before.total).toBe(n);
    const stored = await apiOk("POST", "/api/sounds/upload", { cookie: member, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    const sound = obj(
      (await apiOk("POST", "/api/sounds", { cookie: member, body: { kind: "sfx", name: "Counted click", category: "Counting", fileKey: stored.key } })).sound,
    );
    const added = await list();
    expect(obj(added.counts).sfx).toBe(n + 1);
    expect(added.total).toBe(n + 1);
    expect(arr(added.categories)).toContainEqual(["Counting", 1]);
    // A filtered page still counts its own rows, not the whole kind.
    const filtered = await list("&category=counting");
    expect(filtered.total).toBe(1);
    expect(arr(filtered.sounds).map((s) => obj(s).name)).toEqual(["Counted click"]);
    await apiOk("DELETE", `/api/sounds/${str(sound.id)}`, { cookie: member });
    const after = await list();
    expect(obj(after.counts).sfx).toBe(n);
    expect(after.total).toBe(n);
  });

  it("searches with the ranked search Claude uses", async () => {
    const found = await apiOk("GET", "/api/sounds/search?q=whoosh", { cookie: member });
    expect(shapeOf(found)).toMatchInlineSnapshot(`
      {
        "hits": [
          {
            "matched": [
              "string",
            ],
            "score": "number",
            "sound": {
              "aiTrainingOk": "boolean",
              "aliases": [],
              "bpm": "null",
              "category": "string",
              "contentId": "string",
              "contentType": "string",
              "createdAt": "string",
              "createdByName": "string",
              "credit": "string",
              "creditRequired": "boolean",
              "description": "string",
              "downloadDate": "string",
              "durationMs": "number",
              "energyLowShare": "null",
              "hasFile": "boolean",
              "id": "string",
              "isLoop": "boolean",
              "kind": "string",
              "lastUsedAt": "null",
              "library": "string",
              "license": "string",
              "licenseUrl": "string",
              "licenseVersion": "string",
              "loudnessLufs": "null",
              "name": "string",
              "notes": "string",
              "onsetMs": "null",
              "peakOffsetMs": "null",
              "redistributable": "boolean",
              "risk": "string",
              "riskNote": "string",
              "size": "number",
              "slug": "string",
              "source": "string",
              "sourceUrl": "string",
              "tags": [
                "string",
              ],
              "updatedAt": "string",
              "useCount": "number",
              "useFor": "string",
            },
          },
        ],
        "total": "number",
      }
    `);
    expect(obj(obj(arr(found.hits)[0]).sound).name).toBe("Paper whoosh");
  });

  it("serves a sound's file, updates and archives a sound", async () => {
    const stored = await apiOk("POST", "/api/sounds/upload", { cookie: member, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    const sound = obj((await apiOk("POST", "/api/sounds", { cookie: member, body: { kind: "sfx", name: "Short lived pop", fileKey: stored.key } })).sound);
    const file = await api("GET", `/api/sounds/${str(sound.id)}/file`, { cookie: member });
    expect(file.status).toBe(200);
    expect(file.bytes).toEqual(mp3Bytes());
    const updated = obj((await apiOk("PATCH", `/api/sounds/${str(sound.id)}`, { cookie: member, body: { name: "Pop", tags: ["pop"] } })).sound);
    expect(updated).toMatchObject({ name: "Pop", tags: ["pop"] });
    expect(await apiOk("DELETE", `/api/sounds/${str(sound.id)}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/sounds/${str(sound.id)}/file`, { cookie: member })).status).toBe(404);
  });

  it("refuses a sound without a file, a wrong file type and a wrong kind", async () => {
    expect((await api("POST", "/api/sounds", { cookie: member, body: { kind: "sfx", name: "x" } })).json).toEqual({ error: "Choose an audio file." });
    const wrong = await api("POST", "/api/sounds/upload", { cookie: member, body: "x", headers: { "content-type": "text/plain" } });
    expect(wrong.status).toBe(415);
    expect(wrong.json).toEqual({ error: "Upload an MP3, WAV, OGG, M4A, AAC or FLAC file." });
    const stored = await apiOk("POST", "/api/sounds/upload", { cookie: member, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    expect((await api("POST", "/api/sounds", { cookie: member, body: { kind: "noise", name: "x", fileKey: stored.key } })).json).toEqual({
      error: 'Say what it is: "sfx" for a sound effect or "music" for a music track.',
    });
  });

  it("reads one sound by id or slug, as the list shows it (for a link to a sound)", async () => {
    expect((await api("GET", "/api/sounds/paper-whoosh")).status).toBe(401);
    const missing = await api("GET", "/api/sounds/snd_doesnotexist0", { cookie: member });
    expect(missing.status).toBe(404);
    expect(missing.json).toEqual({ error: 'No sound called "snd_doesnotexist0" in the library.' });
    const listed = arr((await apiOk("GET", "/api/sounds?kind=sfx", { cookie: member })).sounds).find((s) => obj(s).slug === "paper-whoosh");
    const byId = await apiOk("GET", `/api/sounds/${str(obj(listed).id)}`, { cookie: member });
    expect(byId).toEqual({ sound: listed });
    expect(await apiOk("GET", "/api/sounds/paper-whoosh", { cookie: member })).toEqual({ sound: listed });
  });

  it("imports rows and rebuilds the index (admins only)", async () => {
    expect((await api("POST", "/api/sounds/import", { cookie: member, body: { rows: [] } })).status).toBe(403);
    const empty = await api("POST", "/api/sounds/import", { cookie: admin, body: { rows: [] } });
    expect(empty.status).toBe(400);
    expect(empty.json).toEqual({ error: "Send { rows: [...] } with at least one sound." });
    const reindexed = await apiOk("POST", "/api/sounds/reindex", { cookie: admin });
    expect(reindexed).toEqual({ sounds: expect.any(Number) });
  });
});

describe("sound library through MCP", () => {
  it("gives an overview, lists and searches", async () => {
    await expect(stableText(overview)).toMatchFileSnapshot("__snapshots__/sound_library_overview.md");
    expect(stableText(await mcpOk("list_sounds", { kind: "music" }))).toMatchInlineSnapshot(`
      "Sounds 1 to 1.

      ## Music (1)

      ### beds

      - \`calm-piano-bed\` **Calm piano bed** (1:01, loops): Soft piano loop Tags: piano, calm.

      Download the ones you pick with \`get_sounds\`."
    `);
    expect(stableText(await mcpOk("search_sounds", { query: "piano" }))).toMatchInlineSnapshot(`
      "### piano

      - \`calm-piano-bed\` **Calm piano bed** (music, beds, 1:01, loops): Soft piano loop Tags: piano, calm. _(strong match on: piano)_

      Download the ones you pick with \`get_sounds\`. If a result is close but its description or tags are wrong, fix them with \`update_sound\`."
    `);
  });

  it("adds a sound and takes its upload through the signed link once", async () => {
    const added = await mcpOk("add_sound", {
      kind: "sfx",
      name: "Glass ding",
      description: "A bright ding",
      source: "ElevenLabs sound effects",
      license: "ElevenLabs generated, commercial use",
      tags: ["ding"],
    });
    expect(stableText(added)).toMatchInlineSnapshot(`
      "Registered \`glass-ding\`. Now upload the file (MP3, WAV, OGG, M4A, AAC or FLAC, up to 30 MB). Set the content type to match the file:

      \`\`\`bash
      curl -fsS -X PUT -H "Content-Type: audio/mpeg" --data-binary @"path/to/file.mp3" "https://videos.test/api/dl/sounds/<snd-id>?exp=<exp>&sig=<sig>"
      \`\`\`

      The link works for two hours and takes one upload."
    `);
    const [put] = linksIn(added);
    const upload = await api("PUT", put, { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    expect(upload.json).toEqual({ ok: true, sound: "glass-ding", size: mp3Bytes().byteLength });
    expect((await api("PUT", put, { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } })).status).toBe(409);

    const got = await mcpOk("get_sounds", { sounds: ["glass-ding"] });
    expect(stableText(got)).toMatchInlineSnapshot(`
      "### Glass ding (\`glass-ding\`)

      Sound effect, unknown length. A bright ding

      Licence: ElevenLabs generated, commercial use

      \`\`\`bash
      curl -fsSL -o "glass-ding.mp3" "https://videos.test/api/dl/sounds/<snd-id>?exp=<exp>&sig=<sig>"
      \`\`\`"
    `);
    const [download] = linksIn(got);
    const file = await api("GET", download);
    expect(file.status).toBe(200);
    expect(file.bytes).toEqual(mp3Bytes());
  });

  it("updates a sound's description and tags", async () => {
    const stored = await apiOk("POST", "/api/sounds/upload", { cookie: member, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    await apiOk("POST", "/api/sounds", {
      cookie: member,
      body: { kind: "sfx", name: "Door creak", description: "An old door", category: "foley", tags: ["door"], durationMs: 1200, fileKey: stored.key },
    });
    expect(stableText(await mcpOk("update_sound", { sound: "door-creak", add_tags: ["swipe"], notes: "Peak at 200 ms" }))).toMatchInlineSnapshot(`
      "Saved \`door-creak\`.

      - \`door-creak\` **Door creak** (effect, foley, 1.2 s): An old door Tags: door, swipe. Notes: Peak at 200 ms"
    `);
    expect(await mcpCall("update_sound", { sound: "no-such-sound", notes: "x" })).toMatchObject({
      isError: true,
      text: 'No sound called "no-such-sound" in the library.',
    });
  });
});

describe("keeping the library cheap to read", () => {
  it("refuses to page through the whole library and says when a search has more", async () => {
    expect(await mcpOk("list_sounds", { offset: 400 })).toMatch(/too large to read page by page/);
    expect(await mcpOk("search_sounds", { limit: 1 })).toMatch(/More sounds pass this search/);
    expect(await mcpOk("search_sounds", { query: "piano" })).not.toMatch(/More sounds pass/);
  });

  it("counts the vocabulary again after a change only once it is 12 hours old", async () => {
    const t0 = Date.now();
    await removeSetting(env, "sound_vocabulary_cache"); // so the next call counts the library now
    const counted = await soundVocabulary(env, t0);
    const marked = { ...counted, sources: [["cached copy", 1]] };
    await putSetting(env, "sound_vocabulary_cache", JSON.stringify({ at: t0, v: marked }), null);
    // No change since it was counted: kept however old it is.
    expect((await soundVocabulary(env, t0 + 3 * VOCABULARY_MAX_AGE_MS)).sources).toEqual(marked.sources);
    // A change marks it out of date, but it is kept until it is 12 hours old.
    await forgetSoundVocabulary(env, t0 + 1000);
    expect((await soundVocabulary(env, t0 + 2000)).sources).toEqual(marked.sources);
    expect((await soundVocabulary(env, t0 + VOCABULARY_MAX_AGE_MS + 1)).sources).toEqual(counted.sources);
  });
});
