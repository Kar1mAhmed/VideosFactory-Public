// The team's audio folder in Google Drive, through the API, the MCP tools and their signed links.
// Google Drive is mocked: a "VideosFactory" tree (library, uploads) next to a private folder the
// app must never reach. Its own file, so the Drive key and the folder cache are this file's alone.
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { mockFetch, type MockedRequest } from "../helpers/fetch-mock";
import { linksIn, mp3Bytes } from "../helpers/files";
import { api, apiOk, arr, obj, str } from "../helpers/http";
import { mcpCall, mcpOk } from "../helpers/mcp";

let admin = "";
let member = "";

const ROOT = "rootFolder0001";
const LIBRARY = "libFolder00001";
const UPLOADS = "upFolder000001";
const PRIVATE = "privateFolder01";
const INSIDE = "fileInside00001";
const OUTSIDE = "fileOutside0001";
const UPLOAD_SESSION = "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&upload_id=session-1";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

/** What Drive was asked, newest last. */
let driveCalls: MockedRequest[] = [];

function mockDrive() {
  driveCalls = [];
  mockFetch("https://oauth2.googleapis.com/token", () => json({ access_token: "drive-token", expires_in: 3599 }));
  mockFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields",
    (r) => {
      driveCalls.push(r);
      return json({}, 200, { location: UPLOAD_SESSION });
    },
    "POST",
  );
  mockFetch(
    UPLOAD_SESSION,
    (r) => {
      driveCalls.push(r);
      return json({ id: "fileNew0000001", name: "Rain on tin roof.wav", size: "20" });
    },
    "PUT",
  );
  mockFetch("https://www.googleapis.com/drive/v3/files", (r) => {
    driveCalls.push(r);
    const url = new URL(r.url);
    const q = url.searchParams.get("q") ?? "";
    if (q.startsWith("mimeType = 'application/vnd.google-apps.folder'"))
      return json({
        files: [
          { id: ROOT, name: "VideosFactory", parents: ["driveRoot0001"] },
          { id: LIBRARY, name: "library", parents: [ROOT] },
          { id: UPLOADS, name: "uploads", parents: [ROOT] },
          { id: PRIVATE, name: "Private", parents: ["driveRoot0001"] },
        ],
      });
    if (q.startsWith(`'${ROOT}' in parents`))
      return json({
        files: [
          { id: LIBRARY, name: "library", mimeType: "application/vnd.google-apps.folder", modifiedTime: "2026-12-01T00:00:00.000Z" },
          { id: UPLOADS, name: "uploads", mimeType: "application/vnd.google-apps.folder", modifiedTime: "2026-12-01T00:00:00.000Z" },
        ],
      });
    if (q.startsWith(`'${LIBRARY}' in parents`))
      return json({
        files: [{ id: INSIDE, name: "Rain.mp3", mimeType: "audio/mpeg", size: "20", modifiedTime: "2026-12-02T00:00:00.000Z" }],
        nextPageToken: "page-2",
      });
    const meta = url.pathname.split("/").pop() ?? "";
    if (url.searchParams.get("alt") === "media") return new Response(mp3Bytes(), { status: 200, headers: { "content-length": "20" } });
    if (meta === INSIDE) return json({ name: "Rain.mp3", mimeType: "audio/mpeg", size: "20", parents: [LIBRARY] });
    if (meta === OUTSIDE) return json({ name: "secret.mp3", mimeType: "audio/mpeg", size: "20", parents: [PRIVATE] });
    return json({ error: { code: 404 } }, 404);
  });
}

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  await apiOk("POST", "/api/keys", {
    cookie: admin,
    body: { provider: "gdrive", name: "Library drive", value: "folder.apps.googleusercontent.com|client-secret|1//refresh-token" },
  });
});

beforeEach(() => mockDrive());

describe("the audio folder through the API", () => {
  it("needs a sign-in", async () => {
    expect((await api("GET", "/api/audio-folder")).status).toBe(401);
    expect((await api("GET", `/api/audio-folder/files/${INSIDE}`)).status).toBe(401);
    expect((await api("POST", "/api/audio-folder/upload?name=x.mp3", { body: mp3Bytes() })).status).toBe(401);
    expect(driveCalls).toEqual([]);
  });

  it("lists the top folder for any signed-in person, and a folder inside it", async () => {
    const top = await apiOk("GET", "/api/audio-folder", { cookie: member });
    expect(top).toEqual({
      folder: { id: ROOT, path: "VideosFactory" },
      items: [
        { id: LIBRARY, name: "library", mimeType: "application/vnd.google-apps.folder", size: null, modifiedTime: "2026-12-01T00:00:00.000Z", folder: true },
        { id: UPLOADS, name: "uploads", mimeType: "application/vnd.google-apps.folder", size: null, modifiedTime: "2026-12-01T00:00:00.000Z", folder: true },
      ],
      nextPageToken: null,
    });
    const library = await apiOk("GET", `/api/audio-folder?folder=${LIBRARY}&q=rain`, { cookie: member });
    expect(obj(library.folder).path).toBe("VideosFactory/library");
    expect(arr(library.items).map((i) => obj(i).name)).toEqual(["Rain.mp3"]);
    expect(library.nextPageToken).toBe("page-2");
    expect(driveCalls.some((c) => (new URL(c.url).searchParams.get("q") ?? "").endsWith("and name contains 'rain'"))).toBe(true);
  });

  it("refuses a folder outside the team folder", async () => {
    const res = await api("GET", `/api/audio-folder?folder=${PRIVATE}`, { cookie: member });
    expect(res.status).toBe(403);
    expect(res.json).toEqual({ error: "Only folders inside the team's audio folder can be listed." });
  });

  it("plays and downloads a file inside the folder, and nothing outside it", async () => {
    const play = await api("GET", `/api/audio-folder/files/${INSIDE}`, { cookie: member });
    expect(play.status).toBe(200);
    // Whatever type Drive stored, an inline file can never run script on the dashboard's address.
    expect(play.headers.get("content-security-policy")).toContain("sandbox");
    expect(play.headers.get("content-type")).toBe("audio/mpeg");
    expect(play.headers.get("content-disposition")).toBe(`inline; filename="Rain.mp3"; filename*=UTF-8''Rain.mp3`);
    expect(play.bytes).toEqual(mp3Bytes());
    const download = await api("GET", `/api/audio-folder/files/${INSIDE}?download=1`, { cookie: member });
    expect(download.headers.get("content-disposition")).toMatch(/^attachment;/);

    const outside = await api("GET", `/api/audio-folder/files/${OUTSIDE}`, { cookie: member });
    expect(outside.status).toBe(403);
    expect(outside.json).toEqual({ error: "Only files inside the team's audio folder can be opened." });
    expect(driveCalls.some((c) => c.url.includes(`${OUTSIDE}?alt=media`))).toBe(false);

    const bad = await api("GET", "/api/audio-folder/files/not..an..id", { cookie: member });
    expect(bad.status).toBe(400);
  });

  it("refuses an upload that is not audio, and one into a folder outside the tree", async () => {
    const txt = await api("POST", "/api/audio-folder/upload?name=notes.txt", { cookie: member, body: mp3Bytes() });
    expect(txt.status).toBe(415);
    expect(txt.json).toEqual({ error: "Only audio files (mp3, wav, flac, ogg, opus, m4a, aac, aif, aiff, zip) can go in the audio folder." });
    const outside = await api("POST", `/api/audio-folder/upload?folder=${PRIVATE}&name=x.mp3`, { cookie: member, body: mp3Bytes() });
    expect(outside.status).toBe(403);
    expect(driveCalls.filter((c) => c.method !== "GET")).toEqual([]);
  });

  it("uploads audio into the uploads folder and logs it", async () => {
    const saved = await apiOk("POST", `/api/audio-folder/upload?name=${encodeURIComponent("Rain on tin roof.wav")}`, { cookie: member, body: mp3Bytes() });
    expect(saved).toEqual({ ok: true, id: "fileNew0000001", name: "Rain on tin roof.wav", size: 20, folder: UPLOADS });
    expect(driveCalls.filter((c) => c.method !== "GET").map((c) => c.method)).toEqual(["POST", "PUT"]);
    const activity = await apiOk("GET", "/api/activity", { cookie: admin });
    expect(JSON.stringify(activity)).toContain("Uploaded Rain on tin roof.wav to the audio folder");
  });
});

describe("the audio folder through MCP", () => {
  it("browses a folder", async () => {
    const text = await mcpOk("browse_audio_folder", { folder: LIBRARY });
    expect(text).toContain(`## VideosFactory/library (id \`${LIBRARY}\`)`);
    expect(text).toContain(`- Rain.mp3 (id \`${INSIDE}\`, 1 KB)`);
    expect(text).toContain("More entries: call again with page `page-2`.");
  });

  it("gives download links for files inside, an error line for files outside, and the link works", async () => {
    const text = await mcpOk("get_audio_folder_links", { files: [INSIDE, OUTSIDE] });
    expect(text).toContain(`- \`${OUTSIDE}\`: Only files inside the team's audio folder can be opened.`);
    const [link] = linksIn(text);
    expect(link).toContain(`/api/dl/audio-folder/files/${INSIDE}?exp=`);
    const path = link.replace(/^https?:\/\/[^/]+/, "");
    const res = await api("GET", path);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect((await api("GET", path.replace(/sig=[^&]+/, "sig=forged"))).status).toBe(403);
    expect((await api("GET", path.replace(INSIDE, OUTSIDE))).status).toBe(403);
  });

  it("refuses an upload folder outside the tree, and gives an upload link that works", async () => {
    const refused = await mcpCall("upload_to_audio_folder", { folder: PRIVATE });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("Files can only be uploaded into the team's audio folder.");

    const text = await mcpOk("upload_to_audio_folder", {});
    // The whole URL of the curl command (linksIn stops at the ")" of the session's name in by=).
    const link = /"(https?:\/\/[^"]+)"/.exec(text)?.[1] ?? "";
    expect(link).toContain(`/api/dl/audio-folder/upload/${UPLOADS}?exp=`);
    expect(link).toContain("&by=Claude%20(Test%20session)&name=file.wav");
    const path = link.replace(/^https?:\/\/[^/]+/, "").replace(/&name=.*$/, `&name=${encodeURIComponent("Rain on tin roof.wav")}`);
    const saved = await apiOk("PUT", path, { body: mp3Bytes() });
    expect(saved).toEqual({ ok: true, id: "fileNew0000001", name: "Rain on tin roof.wav", size: 20, folder: UPLOADS });
    expect((await api("PUT", path.replace(/sig=[^&]+/, "sig=forged"), { body: mp3Bytes() })).status).toBe(403);
  });
});

describe("a new library sound with Google Drive connected", () => {
  it("stores the file uploaded through add_sound in the library folder", async () => {
    const text = await mcpOk("add_sound", { kind: "sfx", name: "Drive rain", description: "Rain on a roof" });
    const [link] = linksIn(text);
    const saved = await apiOk("PUT", link.replace(/^https?:\/\/[^/]+/, ""), { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    expect(saved.size).toBe(20);
    const start = driveCalls.find((c) => c.method === "POST");
    expect(start?.url).toContain("/upload/drive/v3/files?uploadType=resumable");
    const sound = obj((await apiOk("GET", `/api/sounds/${str(saved.sound)}`, { cookie: member })).sound);
    expect(sound.hasFile).toBe(true);
  });
});
