// The bulk import of the sound library from the index on the library PC (POST /api/sounds/import),
// with real rows: what is stored, what a second run refreshes, and what is refused. Its own file,
// so the library starts empty.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { mp3Bytes } from "../helpers/files";
import { api, apiOk, arr, obj } from "../helpers/http";
import { blockedRequests } from "../helpers/fetch-mock";

let admin = "";

const row = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  kind: "sfx",
  name: `Import ${id.slice(4)}`,
  fileKey: `drive/1AbCdEfGhIjKl${id.slice(4).replace(/-/g, "")}.mp3`,
  category: "impacts",
  tags: ["Boom", "hit"],
  durationMs: 1500,
  source: "Library PC",
  license: "CC0",
  creditRequired: false,
  ...extra,
});

beforeAll(async () => {
  admin = await signIn("admin");
});

describe("POST /api/sounds/import", () => {
  it("adds new sounds, then refreshes measured facts but keeps hand edits", async () => {
    const first = await apiOk("POST", "/api/sounds/import", {
      cookie: admin,
      body: { rows: [row("snd_imp-one"), row("snd_imp-two", { kind: "music", category: "calm", isLoop: true, risk: "attribution" })] },
    });
    expect(first).toEqual({ upserted: 2, rowsWritten: expect.any(Number), skipped: [] });

    const list = await apiOk("GET", "/api/sounds?kind=sfx", { cookie: admin });
    const one = obj(arr(list.sounds).find((s) => obj(s).id === "snd_imp-one"));
    expect(one).toMatchObject({
      slug: "import-imp-one",
      name: "Import imp-one",
      category: "impacts",
      tags: ["boom", "hit"],
      durationMs: 1500,
      contentType: "audio/mpeg",
      hasFile: true,
      risk: "safe",
    });
    const music = await apiOk("GET", "/api/sounds?kind=music", { cookie: admin });
    expect(obj(arr(music.sounds)[0])).toMatchObject({ id: "snd_imp-two", isLoop: true, risk: "attribution" });

    // A person renames one sound; the next import refreshes the length but not the name.
    await apiOk("PATCH", "/api/sounds/snd_imp-one", { cookie: admin, body: { name: "Big boom" } });
    const again = await apiOk("POST", "/api/sounds/import", { cookie: admin, body: { rows: [row("snd_imp-one", { name: "Index name", durationMs: 2500 })] } });
    expect(again).toMatchObject({ upserted: 1, skipped: [] });
    const after = obj(arr((await apiOk("GET", "/api/sounds?kind=sfx", { cookie: admin })).sounds).find((s) => obj(s).id === "snd_imp-one"));
    expect(after).toMatchObject({ name: "Big boom", durationMs: 2500 });

    // Imported sounds are found by the ranked search.
    const found = await apiOk("GET", "/api/sounds/search?q=boom", { cookie: admin });
    expect(arr(found.hits).map((h) => obj(obj(h).sound).id)).toContain("snd_imp-one");
    expect(blockedRequests()).toEqual([]);
  });

  it("skips bad rows, rows sent twice and new sounds whose slug is taken", async () => {
    const stored = await apiOk("POST", "/api/sounds/upload", { cookie: admin, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    await apiOk("POST", "/api/sounds", { cookie: admin, body: { kind: "sfx", name: "Taken name", fileKey: stored.key } });
    const res = await apiOk("POST", "/api/sounds/import", {
      cookie: admin,
      body: { rows: [row("snd_imp-three"), row("snd_imp-three"), row("snd_imp-four", { slug: "taken-name" }), { id: "nope", kind: "sfx" }] },
    });
    expect(res).toEqual({
      upserted: 1,
      rowsWritten: expect.any(Number),
      skipped: [
        { id: "snd_imp-three", reason: "sent twice in this batch" },
        { id: "nope", reason: "id must look like snd_<letters, digits and dashes>" },
        { id: "snd_imp-four", reason: 'slug "taken-name" is taken by another sound' },
      ],
    });
  });

  it("refuses more than 100 rows", async () => {
    const res = await api("POST", "/api/sounds/import", { cookie: admin, body: { rows: Array.from({ length: 101 }, (_, i) => row(`snd_imp-many-${i}`)) } });
    expect(res.status).toBe(413);
    expect(res.json).toEqual({ error: "Send at most 100 sounds per request." });
  });
});
