import { beforeAll, describe, expect, it } from "vitest";
import { inviteAndSignIn, signIn } from "../helpers/auth";
import { blockedRequests, mockFetch } from "../helpers/fetch-mock";
import { pngBytes } from "../helpers/files";
import { api, apiOk, arr, obj, str, type JsonObject } from "../helpers/http";
import { stable } from "../helpers/stable";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

const createIdea = async (cookie: string, body: JsonObject) => apiOk("POST", "/api/ideas", { cookie, body });

describe("ideas board through the API", () => {
  it("adds an idea with a number, and reads it by number or #number", async () => {
    const detail = await createIdea(member, {
      title: "Why cats knead",
      description: "A reel about kneading",
      url: "https://www.instagram.com/reel/abc123/",
      tags: ["Cats", "cats"],
    });
    expect(stable(detail)).toMatchInlineSnapshot(
      { idea: { number: expect.any(Number) } },
      `
      {
        "idea": {
          "assigneeId": null,
          "assigneeName": null,
          "claimedAt": null,
          "closedAt": null,
          "coverId": null,
          "createdAt": "<time>",
          "createdByName": "Max Member",
          "description": "A reel about kneading",
          "dropReason": "",
          "id": "<ida-id>",
          "imageCount": 0,
          "noteCount": 0,
          "number": Any<Number>,
          "platform": "instagram",
          "result": "",
          "status": "open",
          "tags": [
            "cats",
          ],
          "title": "Why cats knead",
          "updatedAt": "<time>",
          "url": "https://www.instagram.com/reel/abc123/",
        },
        "images": [],
        "notes": [],
      }
    `,
    );
    const n = obj(detail.idea).number;
    expect(await apiOk("GET", `/api/ideas/${String(n)}`, { cookie: member })).toEqual(detail);
    expect(await apiOk("GET", `/api/ideas/%23${String(n)}`, { cookie: member })).toEqual(detail);
  });

  it("refuses an idea without a title or with a link that is not a web address", async () => {
    expect((await api("POST", "/api/ideas", { cookie: member, body: { title: "" } })).json).toEqual({ error: "Give the idea a title." });
    expect((await api("POST", "/api/ideas", { cookie: member, body: { title: "x", url: "ftp://nope" } })).json).toEqual({
      error: "That is not a web link. Paste the reel's address, starting with https://.",
    });
    expect((await api("GET", "/api/ideas/99999", { cookie: member })).json).toEqual({ error: "There is no idea #99999." });
  });

  it("takes a YouTube link's thumbnail as the cover (outside call mocked)", async () => {
    mockFetch("https://i.ytimg.com/vi/dQw4w9WgXcQ/", () => new Response(pngBytes(), { headers: { "content-type": "image/jpeg" } }));
    const detail = await createIdea(member, { title: "Music video idea", url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" });
    expect(obj(detail.idea)).toMatchObject({ platform: "youtube", imageCount: 1 });
    expect(blockedRequests()).toEqual([]);
  });

  it("moves through claim, done, reopen, drop with the people rules", async () => {
    const other = await inviteAndSignIn({ name: "Olga Other", email: "olga@videos.test" });
    const idea = obj((await createIdea(member, { title: "Status idea" })).idea);
    const ref = String(idea.number);
    const status = (cookie: string, body: JsonObject) => api("POST", `/api/ideas/${ref}/status`, { cookie, body });

    expect(obj((await status(member, { action: "claim" })).json?.idea as JsonObject)).toMatchObject({ status: "in_progress", assigneeName: "Max Member" });
    const taken = await status(other.cookie, { action: "claim" });
    expect(taken.status).toBe(409);
    expect(taken.json).toEqual({ error: "Someone is already working on this idea. Ask them, or an admin can take it over." });
    expect((await status(other.cookie, { action: "claim", takeOver: true })).json).toEqual({
      error: "Only an admin can take over an idea someone else is working on.",
    });
    expect((await status(other.cookie, { action: "done" })).status).toBe(403);
    expect(obj((await status(admin, { action: "claim", takeOver: true })).json?.idea as JsonObject)).toMatchObject({ assigneeName: "Ada Admin" });
    expect(obj((await status(admin, { action: "done", result: "Made video 12" })).json?.idea as JsonObject)).toMatchObject({
      status: "done",
      result: "Made video 12",
    });
    expect((await status(member, { action: "claim" })).json).toEqual({ error: "This idea is done. Reopen it first if it is worth another go." });
    expect(obj((await status(member, { action: "reopen" })).json?.idea as JsonObject).status).toBe("open");
    expect((await status(member, { action: "drop" })).json).toEqual({ error: "Give a short reason for dropping it, so nobody adds it again." });
    expect(obj((await status(member, { action: "drop", reason: "Done before" })).json?.idea as JsonObject).status).toBe("dropped");
    expect((await status(member, { action: "fly" })).json).toEqual({ error: "Say what to do: claim, release, done, drop, reopen." });
  });

  it("adds notes and pictures, patches, lists with filters, and deletes by the rules", async () => {
    const idea = obj((await createIdea(member, { title: "Notes idea", tags: ["one"] })).idea);
    const ref = String(idea.number);
    const noted = await apiOk("POST", `/api/ideas/${ref}/notes`, { cookie: member, body: { body: "Found a source." } });
    expect(stable(arr(noted.notes).find((n) => obj(n).kind === "note"))).toMatchInlineSnapshot(`
      {
        "authorKind": "user",
        "authorName": "Max Member",
        "body": "Found a source.",
        "createdAt": "<time>",
        "id": "<idn-id>",
        "kind": "note",
      }
    `);

    const key = str((await apiOk("POST", "/api/images/upload", { cookie: member, body: pngBytes(), headers: { "content-type": "image/png" } })).key);
    const withPicture = await apiOk("POST", `/api/ideas/${ref}/images`, { cookie: member, body: { key, caption: "Frame", cover: true } });
    const picture = obj(arr(withPicture.images)[0]);
    expect(obj(withPicture.idea)).toMatchObject({ imageCount: 1, coverId: picture.id });
    const file = await api("GET", `/api/idea-images/${str(picture.id)}`, { cookie: member });
    expect(file.status).toBe(200);
    const removed = await apiOk("DELETE", `/api/ideas/${ref}/images/${str(picture.id)}`, { cookie: member });
    expect(arr(removed.images)).toHaveLength(0);

    const patched = await apiOk("PATCH", `/api/ideas/${ref}`, { cookie: member, body: { title: "Notes idea, renamed" } });
    expect(obj(patched.idea).title).toBe("Notes idea, renamed");

    const found = arr((await apiOk("GET", "/api/ideas?q=renamed", { cookie: member })).ideas);
    expect(found.map((i) => obj(i).id)).toEqual([idea.id]);
    const open = arr((await apiOk("GET", "/api/ideas?status=open", { cookie: member })).ideas);
    expect(open.every((i) => obj(i).status === "open")).toBe(true);

    const other = await inviteAndSignIn({ name: "Nils Notmine", email: "nils@videos.test" });
    const refused = await api("DELETE", `/api/ideas/${ref}`, { cookie: other.cookie });
    expect(refused.status).toBe(403);
    expect(await apiOk("DELETE", `/api/ideas/${ref}`, { cookie: member })).toEqual({ ok: true });
    expect((await api("GET", `/api/ideas/${ref}`, { cookie: member })).status).toBe(404);
  });
});
