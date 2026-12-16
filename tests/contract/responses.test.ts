// Pins the JSON the dashboard's endpoints send, byte for byte: one line per request with its
// status and body, keys in the order the Worker writes them (ids, times, tokens and hashes
// replaced by placeholders). Moving how a response is built (a service, a view, a route) must
// leave this file unchanged; a change here means an endpoint's answer changed.
// Outside services are never called: the flows below stay inside the Worker.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { linksIn, mp3Bytes, pngBytes } from "../helpers/files";
import { api, arr, obj, str, type ApiOptions, type JsonObject } from "../helpers/http";
import { idsIn, mcpOk } from "../helpers/mcp";
import { longDoc, uploadPackage } from "../helpers/packages";
import { stableText } from "../helpers/stable";

let admin = "";
let member = "";
const lines: string[] = [];

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

/** Calls the Worker, records the answer, and returns its JSON body. */
async function record(method: string, path: string, options: ApiOptions = {}, label = ""): Promise<JsonObject> {
  const res = await api(method, path, options);
  const body = res.json ? JSON.stringify(res.json) : `<${res.headers.get("content-type") ?? "no body"}>`;
  lines.push(stableText(`${method} ${label || path} -> ${res.status} ${body}`));
  return res.json ?? {};
}

const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts, one octopus.", hashtags: ["Shorts", "octopus"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts, really.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "The octopus has three.", hashtags: ["octopus"] },
};
/** A signed link with one more path part (blob/<sha>, manifest), its query kept. */
const sub = (link: string, part: string) => {
  const url = new URL(link, "https://placeholder.invalid");
  url.pathname = `${url.pathname.replace(/\/$/, "")}/${part}`;
  return `${url.pathname}${url.search}`;
};
const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0, 109, 112, 52, 50, 105, 115, 111, 109]);

describe("dashboard responses", () => {
  it("are the same, byte for byte", async () => {
    const asAdmin = { cookie: admin };
    const asMember = { cookie: member };

    // ---- auth and team ----
    await record("GET", "/api/auth/state", asMember);
    await record("PUT", "/api/auth/theme", { ...asMember, body: { theme: "dark" } });
    await record("GET", "/api/users", asAdmin);
    const person = await record("POST", "/api/users", { ...asAdmin, body: { name: "Rita Reader", email: "rita@videos.test" } });
    const token = str(person.inviteUrl).split("/").pop() ?? "";
    await record("GET", `/api/auth/invite/${token}`, {}, "/api/auth/invite/<token>");
    await record("POST", `/api/users/${str(person.id)}/invite`, asAdmin);
    await record("PATCH", `/api/users/${str(person.id)}`, { ...asAdmin, body: { role: "admin" } });

    // ---- styles and skills ----
    const style = await record("POST", "/api/styles", { ...asAdmin, body: { name: "Golden style", summary: "Pinned by the response test" } });
    const styleId = str(style.id);
    await record("GET", "/api/styles", asMember);
    const detail = await record("GET", `/api/styles/${styleId}`, asMember);
    const pkg = obj(detail.package);
    await record("PUT", `/api/styles/${styleId}`, {
      ...asMember,
      body: { package: { ...pkg, tokens: { ...obj(pkg.tokens), note: "x" } }, note: "Edited", baseVersion: 1 },
    });
    await record("POST", `/api/styles/${styleId}/restore`, { ...asMember, body: { version: 1 } });
    await record("GET", `/api/styles/${styleId}?version=2`, asMember);
    const copy = await record("POST", "/api/styles", { ...asAdmin, body: { name: "Copied style", fromStyleId: styleId } });
    await record("DELETE", `/api/styles/${str(copy.id)}`, asAdmin);

    const skill = obj(
      (await record("POST", "/api/skills", { ...asAdmin, body: { name: "Golden skill", description: "When the test runs", body: "# Rules\n\nShort." } })).skill,
    );
    await record("GET", "/api/skills", asMember);
    await record("PUT", `/api/skills/${str(skill.id)}`, { ...asAdmin, body: { body: "# Rules\n\nShorter.", note: "Tighter", baseVersion: 1 } });
    await record("GET", `/api/skills/${str(skill.id)}?version=1`, asMember);
    await record("DELETE", `/api/skills/${str(skill.id)}`, asAdmin);

    // A project picks a style only once it has its example frames: upload them through the signed link.
    const [styleUpload] = linksIn(await mcpOk("get_style_upload_link", { style: styleId }));
    for (const n of [1, 2, 3]) {
      const form = new FormData();
      form.append("file", new File([pngBytes()], `frame-${n}.png`, { type: "image/png" }));
      form.append("kind", "example");
      form.append("caption", `Golden frame ${n}`);
      await record("POST", styleUpload, { body: form }, "/api/dl/style-assets/<sty-id>?<signed>");
    }

    // ---- projects ----
    const project = obj((await record("POST", "/api/projects", { ...asAdmin, body: { name: "Golden project", language: "en", styleId } })).project);
    const projectId = str(project.id);
    await record("GET", "/api/projects", asMember);
    await record("GET", `/api/projects/${projectId}`, asMember);
    await record("PATCH", `/api/projects/${projectId}`, { ...asMember, body: { description: "A channel about hearts", settings: { tone: "warm" } } });
    await record("GET", `/api/projects/${projectId}/history`, asMember);
    const projectStyleId = str(obj((await api("GET", `/api/projects/${projectId}`, asMember)).json?.style).id);
    await record("GET", `/api/styles/${projectStyleId}`, asMember, "/api/styles/<project style>");
    await record("POST", `/api/styles/${projectStyleId}/publish`, { ...asMember, body: { name: "Published copy" } }, "/api/styles/<project style>/publish");

    // ---- scripts ----
    const [s1, s2] = idsIn(
      await mcpOk("add_scripts", {
        project: projectId,
        scripts: [
          { title: "Hearts", body: "Octopuses have three hearts.", notes: "A book." },
          { title: "Ink", body: "Squid ink is dark." },
        ],
      }),
      "scr",
    );
    await record("GET", `/api/projects/${projectId}/scripts`, asMember);
    await record("PATCH", `/api/scripts/${s1}`, { ...asMember, body: { body: "Octopuses really have three hearts." } });
    await record("GET", `/api/scripts/${s1}/versions`, asMember);
    await record("POST", `/api/scripts/${s1}/status`, { ...asMember, body: { status: "approved" } });
    const comment = obj(
      (await record("POST", `/api/projects/${projectId}/comments`, { ...asMember, body: { scriptId: s2, body: "Shorter please", quote: "dark" } })).comment,
    );
    await record("POST", `/api/comments/${str(comment.id)}/resolve`, asMember);
    await record("POST", `/api/comments/${str(comment.id)}/reopen`, asMember);
    const request = obj(
      (await record("POST", `/api/projects/${projectId}/script-requests`, { ...asMember, body: { kind: "write", count: 2, brief: "Sea animals" } })).request,
    );
    await record("POST", `/api/script-requests/${str(request.id)}/cancel`, asMember);
    await record("GET", `/api/projects/${projectId}/brief`, asMember);

    // ---- sounds ----
    const audio = await record("POST", "/api/sounds/upload", { ...asMember, body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    const sound = obj(
      (
        await record("POST", "/api/sounds", {
          ...asMember,
          body: {
            kind: "sfx",
            name: "Paper whoosh",
            description: "A quick swipe",
            category: "transitions",
            tags: ["whoosh"],
            durationMs: 600,
            source: "Freesound",
            license: "CC0",
            fileKey: audio.key,
          },
        })
      ).sound,
    );
    await record("PATCH", `/api/sounds/${str(sound.id)}`, { ...asMember, body: { description: "A quick paper swipe" } });
    await record("GET", `/api/sounds/${str(sound.id)}`, asMember);
    await record("GET", "/api/sounds?kind=sfx", asMember);
    await record("GET", "/api/sounds/search?q=whoosh", asMember);
    await record("POST", "/api/sounds/import", {
      ...asAdmin,
      body: {
        rows: [
          {
            id: "snd_golden-one",
            kind: "sfx",
            name: "Boom",
            fileKey: "drive/1AbCdEfGhIjKlgoldenone.mp3",
            category: "impacts",
            tags: ["boom"],
            durationMs: 1500,
            source: "Library PC",
            license: "CC0",
          },
        ],
      },
    });
    await record("POST", "/api/sounds/reindex", asAdmin);
    const soundLink = linksIn(
      await mcpOk("add_sound", { kind: "sfx", name: "Clap", description: "One clap", category: "hits", source: "Test", license: "CC0" }),
    )[0];
    await record("PUT", soundLink, { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } }, "/api/dl/sounds/<link>");

    // ---- ideas (their pictures go through the image store) ----
    const png = await record("POST", "/api/images/upload", { ...asMember, body: pngBytes(), headers: { "content-type": "image/png" } });
    const idea = await record("POST", "/api/ideas", {
      ...asMember,
      body: { title: "Why cats knead", description: "Kneading", url: "https://www.instagram.com/reel/abc123/", tags: ["cats"] },
    });
    const ideaNumber = String(obj(idea.idea).number);
    await record("GET", "/api/ideas", asMember);
    await record("GET", `/api/ideas/${ideaNumber}`, asMember);
    await record("PATCH", `/api/ideas/${ideaNumber}`, { ...asMember, body: { description: "Kneading, explained" } });
    await record("POST", `/api/ideas/${ideaNumber}/status`, { ...asMember, body: { action: "claim" } });
    await record("POST", `/api/ideas/${ideaNumber}/notes`, { ...asMember, body: { body: "Found a clip" } });
    const withImage = await record("POST", `/api/ideas/${ideaNumber}/images`, {
      ...asMember,
      body: { key: png.key, width: 1, height: 1, caption: "Paws", cover: true },
    });
    const ideaImage = str(obj(arr(withImage.images)[0]).id);
    const ideaLink = linksIn(await mcpOk("add_idea", { title: "Glass octopus", url: "https://www.tiktok.com/@a/video/1" })).find((l) =>
      l.startsWith("/api/dl/ideas/"),
    );
    await record("PUT", ideaLink ?? "/api/dl/ideas/missing", { body: pngBytes(), headers: { "content-type": "image/png" } }, "/api/dl/ideas/<link>");
    await record("DELETE", `/api/ideas/${ideaNumber}/images/${ideaImage}`, asMember);
    await record("DELETE", `/api/ideas/${ideaNumber}`, asAdmin);

    // ---- sources and components ----
    const sourceReply = await mcpOk("save_video_source", { project: projectId, title: "Golden source", summary: "A test video" });
    const sourceId = idsIn(sourceReply, "src")[0];
    const sourceLink = linksIn(sourceReply)[0];
    await uploadPackage(sourceLink, [
      { path: "remotion/src/golden/SOURCE.md", content: longDoc("Golden source") },
      { path: "remotion/src/golden/Main.tsx", content: "export const Main = () => null;\n" },
    ]);
    const blobBytes = new TextEncoder().encode("a new blob\n");
    const blobSha = [...new Uint8Array(await crypto.subtle.digest("SHA-256", blobBytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await record(
      "PUT",
      sub(sourceLink, `blob/${blobSha}`),
      { body: blobBytes, headers: { "content-type": "application/octet-stream" } },
      "/api/dl/sources/<link>/blob/<sha>",
    );
    const sourceGet = linksIn(await mcpOk("get_video_source", { source: sourceId })).find((l) => l.startsWith("/api/dl/sources/")) ?? "/api/dl/sources/missing";
    await record("GET", sub(sourceGet, "manifest"), {}, "/api/dl/sources/<link>/manifest");
    await record("GET", "/api/sources", asMember);
    await record("GET", `/api/sources/${sourceId}`, asMember);

    const componentReply = await mcpOk("save_component", {
      project: projectId,
      name: "Golden mascot",
      slug: "golden-mascot",
      kind: "character",
      summary: "A mascot rig with blinking eyes and three poses for intros.",
      use_when: "The mascot appears",
    });
    const componentId = idsIn(componentReply, "cmp")[0];
    const componentLink = linksIn(componentReply)[0];
    const committed = await uploadPackage(componentLink, [
      { path: "remotion/src/components/golden-mascot/COMPONENT.md", content: longDoc("Golden mascot") },
      { path: "remotion/src/components/golden-mascot/index.tsx", content: "export const Mascot = () => null;\n" },
    ]);
    lines.push(stableText(`component commit -> ${JSON.stringify(committed)}`));
    await record("PUT", sub(componentLink, "preview"), { body: pngBytes(), headers: { "content-type": "image/png" } }, "/api/dl/components/<link>/preview");
    await record(
      "PUT",
      sub(componentLink, `blob/${blobSha}`),
      { body: blobBytes, headers: { "content-type": "application/octet-stream" } },
      "/api/dl/components/<link>/blob/<sha>",
    );
    const componentGet =
      linksIn(await mcpOk("get_component", { component: componentId })).find((l) => l.startsWith("/api/dl/components/")) ?? "/api/dl/components/missing";
    await record("GET", sub(componentGet, "manifest"), {}, "/api/dl/components/<link>/manifest");
    await record("GET", "/api/components", asMember);
    await record("GET", `/api/components?project=${projectId}&q=mascot&retired=1`, asMember, "/api/components?project=<prj>&q=mascot&retired=1");
    await record("GET", `/api/components/${componentId}`, asMember);
    await record("PATCH", `/api/components/${componentId}`, { ...asMember, body: { alwaysUse: true, useWhen: "Every intro" } });

    // ---- voiceovers and videos ----
    const voReply = await mcpOk("add_voiceover", {
      project: projectId,
      title: "Hearts take",
      script: "Octopuses have three hearts.",
      voice_id: "abc123",
      voice_name: "Narrator",
      model: "eleven_v4",
      duration_ms: 4200,
      script_id: s1,
    });
    const voId = idsIn(voReply, "vo")[0];
    await record("PUT", linksIn(voReply)[0], { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } }, "/api/dl/voiceovers/<link>");
    await record("GET", "/api/voiceovers", asMember);
    await record("GET", `/api/voiceovers/${voId}`, asMember);
    await record("PATCH", `/api/voiceovers/${voId}`, { ...asMember, body: { notes: "Good take" } });
    const videoReply = await mcpOk("add_video", {
      project: projectId,
      title: "Octopus hearts",
      status: "review",
      captions: CAPTIONS,
      source: sourceId,
      voiceover: voId,
      script_id: s1,
    });
    const videoId = idsIn(videoReply, "vid")[0];
    await record("PUT", linksIn(videoReply)[0], { body: MP4, headers: { "content-type": "video/mp4" } }, "/api/dl/videos/<link>");
    await record("GET", "/api/videos", asMember);
    await record("GET", `/api/videos/${videoId}`, asMember);
    await record("PATCH", `/api/videos/${videoId}`, { ...asMember, body: { status: "approved" } });
    await record("GET", `/api/videos/${videoId}/checks`, asMember);
    await record("POST", `/api/videos/${videoId}/checks`, asMember);
    const manual = await record("POST", `/api/videos/${videoId}/manual-posts`, {
      ...asMember,
      body: { platform: "youtube", url: "https://youtube.com/shorts/abc" },
    });
    const youtube = obj(arr(obj(manual.video).platforms).find((p) => obj(p).platform === "youtube"));
    await record("DELETE", `/api/manual-posts/${str(obj(arr(youtube.channels)[0]).manualId)}`, asMember);
    await record("GET", `/api/sources/${sourceId}`, asMember, "/api/sources/<id> (with its video)");

    // ---- publishing ----
    const account = obj(
      (
        await record("POST", "/api/social-accounts", {
          ...asAdmin,
          body: { projectId, platform: "youtube", displayName: "Golden Channel", platformAccountId: "yt-golden" },
        })
      ).account,
    );
    await record("POST", `/api/social-accounts/${str(account.id)}/tokens`, { ...asAdmin, body: { accessToken: "test-access-token", expiresInSeconds: 3600 } });
    await record("GET", `/api/social-accounts?project=${projectId}`, asAdmin);
    await record("GET", "/api/social-accounts", asMember);
    const link = await record("POST", "/api/connect-links", { ...asAdmin, body: { projectId, label: "For Sam" } });
    await record("GET", "/api/connect-links", asAdmin);
    await record("DELETE", `/api/connect-links/${str(obj(link.link).id)}`, asAdmin);
    const queued = await record("POST", "/api/publications", {
      ...asAdmin,
      body: { videoId, platforms: [{ platform: "youtube", accountId: str(account.id), scheduledFor: "2030-01-01T10:00:00.000Z" }] },
    });
    const publicationId = str(obj(arr(queued.publications)[0]).id);
    await record("GET", `/api/publications?video=${videoId}`, asMember);
    await record("GET", `/api/publications/${publicationId}`, asMember);
    await record("DELETE", `/api/publications/${publicationId}`, asAdmin);
    const other = obj((await record("POST", "/api/projects", { ...asAdmin, body: { name: "Other project", language: "en", styleId } })).project);
    await record("PATCH", `/api/social-accounts/${str(account.id)}`, { ...asAdmin, body: { projectId: str(other.id) } });
    await record("DELETE", `/api/social-accounts/${str(account.id)}`, asAdmin);

    // ---- analytics, settings, activity ----
    await record("GET", "/api/analytics", asMember);
    await record("GET", `/api/analytics?project=${projectId}&days=30`, asMember);
    await record("POST", "/api/analytics/refresh", { ...asMember, body: {} });
    await record("GET", "/api/keys", asAdmin);
    await record("GET", "/api/claude", asAdmin);
    await record("GET", "/api/activity", asMember);

    // ---- community ----
    const thread = obj((await record("POST", "/api/community/posts", { ...asMember, body: { body: "Finished the hook.", projectId, videoId } })).post);
    const reply = obj(
      (await record("POST", "/api/community/posts", { ...asAdmin, body: { body: "Looks good.", replyTo: str(thread.id), scriptId: s2 } })).post,
    );
    await mcpOk("post_to_community", { body: "Picking up the voiceover.", project: projectId });
    await record("GET", "/api/community", asMember);
    await record("GET", `/api/community?project=${projectId}`, asAdmin);
    await record("DELETE", `/api/community/posts/${str(reply.id)}`, asAdmin);
    await record("DELETE", `/api/community/posts/${str(thread.id)}`, asMember);

    // ---- what is removed last ----
    await record("POST", `/api/videos/${videoId}/manual-posts`, { ...asMember, body: { platform: "tiktok", url: "https://www.tiktok.com/@golden/video/1" } });
    await record("POST", `/api/videos/${videoId}/remove-file`, asMember);
    await record("DELETE", `/api/videos/${videoId}`, asMember);
    await record("DELETE", `/api/voiceovers/${voId}`, asMember);
    await record("DELETE", `/api/components/${componentId}`, asAdmin);
    await record("DELETE", `/api/sources/${sourceId}`, asAdmin);
    await record("DELETE", `/api/sounds/${str(sound.id)}`, asMember);
    await record("DELETE", `/api/scripts/${s2}`, asMember);
    await record("DELETE", `/api/projects/${projectId}`, asAdmin);

    await expect(lines.join("\n") + "\n").toMatchFileSnapshot("__snapshots__/responses.txt");
  });
});
