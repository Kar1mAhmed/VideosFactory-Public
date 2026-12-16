// Posting to the platforms, reading stats, renewing tokens and the OAuth callbacks, with every
// outside call mocked. Each test asserts the exact outgoing requests (URL, method, the headers
// and body fields that matter) and what was stored, so the publishing code can be restructured
// and proven to behave the same.
// The Worker reads the platform secrets from `env` only, and vitest.config.ts blanks them; these
// tests call the app's fetch handler (and the cron functions) with an env that has test values.
import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { syncStats } from "../../src/worker/features/analytics";
import { renewIdleTokens, runDuePublications } from "../../src/worker/features/publishing";
import { app } from "../../src/worker/index";
import type { Env } from "../../src/worker/platform/env";
import { signIn } from "../helpers/auth";
import { blockedRequests, mockFetch, resetFetchMocks } from "../helpers/fetch-mock";
import { linksIn } from "../helpers/files";
import { ORIGIN, api, apiOk, arr, cookieFrom, obj, str, type JsonObject } from "../helpers/http";
import { idsIn, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";
import { stable } from "../helpers/stable";
import { TEST_PUBLIC_ORIGIN } from "../helpers/test-env";

const SECRETS = {
  GOOGLE_CLIENT_ID: "google-client",
  GOOGLE_CLIENT_SECRET: "google-secret",
  META_APP_ID: "meta-app",
  META_APP_SECRET: "meta-secret",
  INSTAGRAM_APP_ID: "ig-app",
  INSTAGRAM_APP_SECRET: "ig-secret",
  TIKTOK_CLIENT_KEY: "tiktok-key",
  TIKTOK_CLIENT_SECRET: "tiktok-secret",
};
const testEnv = { ...env, ...SECRETS } as Env;

const MP4 = new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112, 109, 112, 52, 50, 0, 0, 0, 0, 109, 112, 52, 50, 105, 115, 111, 109]);

const CAPTIONS = {
  youtube: { title: "Why octopuses have three hearts", text: "Three hearts, one octopus.", hashtags: ["Shorts", "octopus"] },
  tiktok: { text: "Three hearts?", hashtags: ["octopus"] },
  instagram: { text: "Three hearts, really.", hashtags: ["octopus"] },
  facebook: { title: "Three hearts", text: "The octopus has three.", hashtags: ["octopus"] },
};

// ---- what the Worker sent ----

interface Sent {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
  size: number;
}

let sent: Sent[] = [];
let guarded: typeof fetch;

// Wraps the fetch guard of tests/setup/workers.ts: records each request with its headers and
// body, then hands it on (with the body read into bytes) to the mocks.
beforeAll(() => {
  guarded = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const headers = Object.fromEntries(new Headers(init?.headers).entries());
    let forward = init;
    let body = "";
    let size = 0;
    if (init?.body != null) {
      const bytes = new Uint8Array(await new Response(init.body).arrayBuffer());
      body = new TextDecoder().decode(bytes);
      size = bytes.byteLength;
      forward = { ...init, body: bytes };
    }
    sent.push({ url, method, headers, body, size });
    return guarded(input, forward);
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = guarded;
});

afterEach(() => {
  sent = [];
});

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", ...headers } });

const form = (s: Sent) => Object.fromEntries(new URLSearchParams(s.body));
const query = (s: Sent) => Object.fromEntries(new URL(s.url).searchParams);
const route = (s: Sent) => `${s.method} ${s.url}`;

// ---- calling the Worker with the test secrets ----

interface CallOptions {
  cookie?: string;
  body?: unknown;
  /** The Worker's environment for this request; the test secrets by default. */
  env?: Env;
}

async function call(method: string, path: string, options: CallOptions = {}): Promise<Response> {
  const headers = new Headers();
  if (options.cookie) headers.set("cookie", options.cookie);
  let body: string | undefined;
  if (options.body !== undefined) {
    headers.set("content-type", "application/json");
    body = JSON.stringify(options.body);
  }
  const ctx = createExecutionContext();
  const res = await app.fetch(new Request(`${ORIGIN}${path}`, { method, headers, body, redirect: "manual" }), options.env ?? testEnv, ctx);
  await waitOnExecutionContext(ctx);
  return res;
}

async function callJson(method: string, path: string, options: CallOptions = {}): Promise<JsonObject> {
  const res = await call(method, path, options);
  const text = await res.text();
  if (res.status !== 200) throw new Error(`${method} ${path} returned ${res.status}: ${text.slice(0, 500)}`);
  return JSON.parse(text) as JsonObject;
}

// ---- setup through the API ----

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
});

async function addAccount(projectId: string, platform: string, name: string, tokens: JsonObject): Promise<string> {
  const account = obj(
    (
      await apiOk("POST", "/api/social-accounts", {
        cookie: admin,
        body: { projectId, platform, displayName: name, platformAccountId: `${platform}-${name.replace(/\s/g, "-")}` },
      })
    ).account,
  );
  await apiOk("POST", `/api/social-accounts/${str(account.id)}/tokens`, { cookie: admin, body: tokens });
  return str(account.id);
}

/** A video with captions and a 24-byte file, approved. */
async function approvedVideo(projectId: string, title = "Octopus hearts"): Promise<string> {
  const reply = await mcpOk("add_video", { project: projectId, title, status: "draft", captions: CAPTIONS });
  const videoId = idsIn(reply, "vid")[0];
  const filePut = linksIn(reply)[0];
  expect((await api("PUT", filePut, { body: MP4, headers: { "content-type": "video/mp4" } })).status).toBe(200);
  await apiOk("PATCH", `/api/videos/${videoId}`, { cookie: member, body: { status: "approved" } });
  return videoId;
}

/** The person's TikTok choices: everyone, every interaction allowed, nothing commercial. */
const TT_EVERYONE = {
  privacy: "PUBLIC_TO_EVERYONE",
  allowComments: true,
  allowDuet: true,
  allowStitch: true,
  disclose: false,
  yourBrand: false,
  brandedContent: false,
};

async function queue(videoId: string, platform: string, accountId: string, extra: JsonObject = {}): Promise<string> {
  const created = await apiOk("POST", "/api/publications", {
    cookie: admin,
    body: { videoId, platforms: [{ platform, accountId, ...extra }] },
  });
  return str(obj(arr(created.publications)[0]).id);
}

async function publish(publicationId: string, withEnv: Env = testEnv): Promise<JsonObject> {
  return obj((await callJson("POST", `/api/publications/${publicationId}/publish`, { cookie: admin, env: withEnv })).publication);
}

async function accountOf(projectId: string, accountId: string): Promise<JsonObject> {
  const accounts = arr((await apiOk("GET", `/api/social-accounts?project=${projectId}`, { cookie: admin })).accounts);
  return obj(accounts.find((a) => obj(a).id === accountId));
}

async function storedTokens(accountId: string) {
  return env.DB.prepare("SELECT access_token_enc, refresh_token_enc, token_expires_at, status, error_message FROM social_accounts WHERE id = ?")
    .bind(accountId)
    .first<{ access_token_enc: string | null; refresh_token_enc: string | null; token_expires_at: string | null; status: string; error_message: string }>();
}

const YT_INIT = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const YT_SESSION = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=session-1";

function mockYouTubeUpload(videoId: string): void {
  mockFetch(YT_INIT, () => new Response("", { status: 200, headers: { Location: YT_SESSION } }), "POST");
  mockFetch(YT_SESSION, () => json({ id: videoId, status: { uploadStatus: "uploaded" } }), "PUT");
}

// ---------------------------------------------------------------------------------------------

describe("posting to YouTube", () => {
  it("uploads the file in a resumable session with the project's language and the YouTube caption", async () => {
    const project = await seedProject({ name: "Tube project" });
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Octo Tube", { accessToken: "yt-access", expiresInSeconds: 3600 });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "youtube", accountId);
    mockYouTubeUpload("yt-video-1");

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${YT_INIT}`, `PUT ${YT_SESSION}`]);
    expect(sent[0].headers).toMatchObject({ authorization: "Bearer yt-access", "content-type": "application/json", "x-upload-content-type": "video/mp4" });
    expect(JSON.parse(sent[0].body)).toMatchInlineSnapshot(`
      {
        "snippet": {
          "categoryId": "22",
          "defaultAudioLanguage": "en",
          "defaultLanguage": "en",
          "description": "Three hearts, one octopus.

      #Shorts #octopus",
          "tags": [
            "Shorts",
            "octopus",
          ],
          "title": "Why octopuses have three hearts",
        },
        "status": {
          "containsSyntheticMedia": false,
          "privacyStatus": "public",
          "selfDeclaredMadeForKids": false,
        },
      }
    `);
    expect(sent[1].headers).toMatchObject({ "content-length": "24", "content-range": "bytes 0-23/24" });
    expect(sent[1].size).toBe(24);

    expect(stable(result)).toMatchInlineSnapshot(`
      {
        "accountId": "<soc-id>",
        "accountName": "Octo Tube",
        "createdAt": "<time>",
        "error": "",
        "id": "<pub-id>",
        "platform": "youtube",
        "platformPostId": "yt-video-1",
        "platformUrl": "https://www.youtube.com/shorts/yt-video-1",
        "postedAt": "<time>",
        "privacy": "public",
        "retryCount": 0,
        "scheduledFor": null,
        "startedAt": "<time>",
        "status": "posted",
        "updatedAt": "<time>",
        "videoId": "<vid-id>",
        "views": null,
      }
    `);
    const video = obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video);
    expect(video.status).toBe("published");
    // It remembers it was approved, the status it goes back to if it is ever live nowhere.
    const stored = await env.DB.prepare("SELECT published_from FROM videos WHERE id = ?").bind(videoId).first<{ published_from: string | null }>();
    expect(stored?.published_from).toBe("approved");
    expect(blockedRequests()).toEqual([]);
  });

  it("goes back to approved when a video posted by the factory and by hand loses the posts", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Back Tube", { accessToken: "yt-access", expiresInSeconds: 3600 });
    const videoId = await approvedVideo(projectId);
    mockYouTubeUpload("yt-video-back");
    expect((await publish(await queue(videoId, "youtube", accountId))).status).toBe("posted");
    const posted = obj((await apiOk("POST", `/api/videos/${videoId}/manual-posts`, { cookie: member, body: { platform: "tiktok" } })).video);
    const manualId = str(obj(arr(obj(arr(posted.platforms).find((p) => obj(p).platform === "tiktok")).channels)[0]).manualId);
    // The YouTube post is taken down outside the dashboard (nothing in the API removes a factory post).
    await env.DB.prepare("UPDATE publications SET status = 'failed' WHERE video_id = ?").bind(videoId).run();
    const removed = obj((await apiOk("DELETE", `/api/manual-posts/${manualId}`, { cookie: member })).video);
    expect(removed.status).toBe("approved");
  });

  it("fails the post on a quota 403 but leaves the channel connected", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Quota Tube", { accessToken: "yt-access" });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "youtube", accountId);
    mockFetch(
      YT_INIT,
      () => new Response('{"error":{"code":403,"message":"The request cannot be completed because you have exceeded your quota."}}', { status: 403 }),
      "POST",
    );

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${YT_INIT}`]);
    expect({ status: result.status, error: result.error, retryCount: result.retryCount }).toMatchInlineSnapshot(`
      {
        "error": "YouTube init failed (403): {"error":{"code":403,"message":"The request cannot be completed because you have exceeded your quota."}}",
        "retryCount": 1,
        "status": "failed",
      }
    `);
    const account = await accountOf(projectId, accountId);
    expect({ status: account.status, errorMessage: account.errorMessage }).toEqual({ status: "connected", errorMessage: "" });
    expect(obj((await apiOk("GET", `/api/videos/${videoId}`, { cookie: member })).video).status).toBe("approved");
  });

  it("keeps YouTube's reason when its long message pushes it out of the text, and still leaves the channel connected", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Limit Tube", { accessToken: "yt-access" });
    const publicationId = await queue(await approvedVideo(projectId), "youtube", accountId);
    const long = "The user has exceeded the number of videos they may upload. ".repeat(6);
    mockFetch(
      YT_INIT,
      () => json({ error: { code: 400, message: long, errors: [{ message: long, domain: "youtube.video", reason: "uploadLimitExceeded" }] } }, 400),
      "POST",
    );

    const result = await publish(publicationId);

    expect(result.status).toBe("failed");
    expect(str(result.error).endsWith(" [reason: uploadLimitExceeded]")).toBe(true);
    expect((await accountOf(projectId, accountId)).status).toBe("connected");
  });

  it("leaves the channel connected when the token renewal fails because Google did not answer", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Busy Tube", { accessToken: "yt-old", refreshToken: "yt-refresh", expiresInSeconds: 3600 });
    const publicationId = await queue(await approvedVideo(projectId), "youtube", accountId);
    mockFetch(YT_INIT, () => new Response("Invalid Credentials", { status: 401 }), "POST");
    mockFetch("https://oauth2.googleapis.com/token", () => json({ error: "backend_error" }, 503), "POST");

    const result = await publish(publicationId);

    expect(result.status).toBe("failed");
    expect(str(result.error)).toMatch(/^The Google token could not be renewed right now; it will be tried again\./);
    const account = await accountOf(projectId, accountId);
    expect(account.status).toBe("connected");
    expect(str(account.errorMessage ?? "")).toBe("");
  });

  it("flags the channel when YouTube answers 401 and the token cannot be renewed", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Revoked Tube", { accessToken: "yt-old", refreshToken: "yt-refresh", expiresInSeconds: 3600 });
    const publicationId = await queue(await approvedVideo(projectId), "youtube", accountId);
    mockFetch(YT_INIT, () => new Response("Invalid Credentials", { status: 401 }), "POST");
    mockFetch(
      "https://oauth2.googleapis.com/token",
      () => json({ error: "invalid_grant", error_description: "Token has been expired or revoked." }, 400),
      "POST",
    );

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${YT_INIT}`, "POST https://oauth2.googleapis.com/token"]);
    expect(result.status).toBe("failed");
    expect(result.error).toBe(
      "Could not renew the Google token. Reconnect the account with Google. Google token request failed (400): Token has been expired or revoked.",
    );
    const account = await accountOf(projectId, accountId);
    expect(account.status).toBe("error");
    expect(str(account.errorMessage)).toMatch(/^Could not renew the Google token/);
  });

  it("renews an expiring token before posting, and again when YouTube answers 401", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Renew Tube", { accessToken: "yt-old", refreshToken: "yt-refresh", expiresInSeconds: 60 });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "youtube", accountId);
    let renewals = 0;
    mockFetch(
      "https://oauth2.googleapis.com/token",
      () => json({ access_token: `yt-new-${++renewals}`, expires_in: 3599, scope: "https://www.googleapis.com/auth/youtube.upload" }),
      "POST",
    );
    let inits = 0;
    mockFetch(
      YT_INIT,
      () => (++inits === 1 ? new Response("Invalid Credentials", { status: 401 }) : new Response("", { status: 200, headers: { Location: YT_SESSION } })),
      "POST",
    );
    mockFetch(YT_SESSION, () => json({ id: "yt-video-2" }), "PUT");

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([
      "POST https://oauth2.googleapis.com/token",
      `POST ${YT_INIT}`,
      "POST https://oauth2.googleapis.com/token",
      `POST ${YT_INIT}`,
      `PUT ${YT_SESSION}`,
    ]);
    expect(form(sent[0])).toEqual({ client_id: "google-client", client_secret: "google-secret", refresh_token: "yt-refresh", grant_type: "refresh_token" });
    expect(sent[1].headers.authorization).toBe("Bearer yt-new-1");
    expect(sent[3].headers.authorization).toBe("Bearer yt-new-2");
    expect({ status: result.status, platformPostId: result.platformPostId, platformUrl: result.platformUrl }).toEqual({
      status: "posted",
      platformPostId: "yt-video-2",
      platformUrl: "https://www.youtube.com/shorts/yt-video-2",
    });
    const stored = await storedTokens(accountId);
    expect({ access: stored?.access_token_enc, refresh: stored?.refresh_token_enc, status: stored?.status }).toEqual({
      access: "yt-new-2",
      refresh: "yt-refresh",
      status: "connected",
    });
  });
});

describe("the AI label", () => {
  it("is sent on when the project's style is marked realistic, even without a voiceover", async () => {
    const project = await seedProject({ name: "Realistic project" });
    const projectId = str(project.id);
    await mcpOk("update_style", { style: str(project.styleId), tokens: { disclosure: { realistic: true } }, note: "Real photos" });
    const accountId = await addAccount(projectId, "youtube", "Real Tube", { accessToken: "yt-access", expiresInSeconds: 3600 });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "youtube", accountId);
    mockYouTubeUpload("yt-video-real");

    expect((await publish(publicationId)).status).toBe("posted");
    expect(JSON.parse(sent[0].body).status.containsSyntheticMedia).toBe(true);
  });
});

describe("posting to TikTok", () => {
  const PUBLISH = "https://open.tiktokapis.com/v2/post/publish/";
  const UPLOAD = "https://open-upload.tiktokapis.com/video/?upload_id=tt-1";

  it("asks for the privacy options, uploads in one chunk and waits for the post id", { timeout: 30_000 }, async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Octo Tok", { accessToken: "tt-access" });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "tiktok", accountId, { tiktok: TT_EVERYONE });
    mockFetch(PUBLISH, (r) => {
      if (r.url.endsWith("creator_info/query/")) return json({ data: { privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"] }, error: { code: "ok" } });
      if (r.url.endsWith("video/init/")) return json({ data: { publish_id: "v_pub_1", upload_url: UPLOAD }, error: { code: "ok" } });
      return json({ data: { status: "PUBLISH_COMPLETE", publicaly_available_post_id: [7300000000001] }, error: { code: "ok" } });
    });
    mockFetch(UPLOAD, () => new Response("", { status: 201 }), "PUT");

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${PUBLISH}creator_info/query/`, `POST ${PUBLISH}video/init/`, `PUT ${UPLOAD}`, `POST ${PUBLISH}status/fetch/`]);
    expect(sent[0].headers).toMatchObject({ authorization: "Bearer tt-access", "content-type": "application/json; charset=UTF-8" });
    expect(JSON.parse(sent[1].body)).toMatchInlineSnapshot(`
      {
        "post_info": {
          "brand_content_toggle": false,
          "brand_organic_toggle": false,
          "disable_comment": false,
          "disable_duet": false,
          "disable_stitch": false,
          "is_aigc": false,
          "privacy_level": "PUBLIC_TO_EVERYONE",
          "title": "Three hearts?

      #octopus",
        },
        "source_info": {
          "chunk_size": 24,
          "source": "FILE_UPLOAD",
          "total_chunk_count": 1,
          "video_size": 24,
        },
      }
    `);
    expect(sent[2].headers).toMatchObject({ "content-type": "video/mp4", "content-range": "bytes 0-23/24", "content-length": "24" });
    expect(sent[2].size).toBe(24);
    expect(JSON.parse(sent[3].body)).toEqual({ publish_id: "v_pub_1" });
    expect({ status: result.status, platformPostId: result.platformPostId, platformUrl: result.platformUrl }).toMatchInlineSnapshot(`
      {
        "platformPostId": "7300000000001",
        "platformUrl": "https://www.tiktok.com/@/video/7300000000001",
        "status": "posted",
      }
    `);
  });

  it("posts with the person's choices from the send dialog; what the account turned off stays off", { timeout: 30_000 }, async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Chosen Tok", { accessToken: "tt-access" });
    const videoId = await approvedVideo(projectId);
    const tiktok = {
      privacy: "FOLLOWER_OF_CREATOR",
      allowComments: true,
      allowDuet: false,
      allowStitch: true,
      disclose: true,
      yourBrand: false,
      brandedContent: true,
    };
    const publicationId = await queue(videoId, "tiktok", accountId, { tiktok });
    const stored = await env.DB.prepare("SELECT privacy, options_json FROM publications WHERE id = ?")
      .bind(publicationId)
      .first<{ privacy: string; options_json: string }>();
    expect(stored?.privacy).toBe("unlisted");
    expect(JSON.parse(stored?.options_json ?? "{}")).toEqual(tiktok);
    mockFetch(PUBLISH, (r) => {
      if (r.url.endsWith("creator_info/query/"))
        return json({
          data: { creator_username: "chosen.tok", privacy_level_options: ["FOLLOWER_OF_CREATOR", "SELF_ONLY"], stitch_disabled: true },
          error: { code: "ok" },
        });
      if (r.url.endsWith("video/init/")) return json({ data: { publish_id: "v_pub_2", upload_url: UPLOAD }, error: { code: "ok" } });
      return json({ data: { status: "PUBLISH_COMPLETE" }, error: { code: "ok" } });
    });
    mockFetch(UPLOAD, () => new Response("", { status: 201 }), "PUT");

    const result = await publish(publicationId);

    expect(result.status).toBe("posted");
    // Not public: TikTok gives no post id, so the link is the account's profile.
    expect(result.platformUrl).toBe("https://www.tiktok.com/@chosen.tok");
    expect(JSON.parse(sent[1].body).post_info).toMatchObject({
      privacy_level: "FOLLOWER_OF_CREATOR",
      disable_comment: false,
      disable_duet: true,
      // Ticked, but the account has turned Stitch off.
      disable_stitch: true,
      brand_organic_toggle: false,
      brand_content_toggle: true,
    });
  });

  it("does not post when the account no longer allows the chosen audience", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Private Tok", { accessToken: "tt-access" });
    const videoId = await approvedVideo(projectId);
    const tiktok = {
      privacy: "PUBLIC_TO_EVERYONE",
      allowComments: false,
      allowDuet: false,
      allowStitch: false,
      disclose: false,
      yourBrand: false,
      brandedContent: false,
    };
    const publicationId = await queue(videoId, "tiktok", accountId, { tiktok });
    mockFetch(PUBLISH, () => json({ data: { privacy_level_options: ["SELF_ONLY"] }, error: { code: "ok" } }));

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${PUBLISH}creator_info/query/`]);
    expect(result.status).toBe("failed");
    expect(result.error).toMatch(/^TikTok no longer lets this account post to PUBLIC_TO_EVERYONE \(it allows SELF_ONLY\)/);
  });

  it("refuses a TikTok post nobody chose the settings for, and never sends one queued without them", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Bare Tok", { accessToken: "tt-access" });
    const videoId = await approvedVideo(projectId);

    const refused = await call("POST", "/api/publications", { cookie: admin, body: { videoId, platforms: [{ platform: "tiktok", accountId }] } });
    expect(refused.status).toBe(400);
    expect(str(obj(await refused.json()).error)).toMatch(/^TikTok needs the person's own choices/);

    // A row queued before choices were required: the publisher stops before calling TikTok.
    await env.DB.prepare(
      "INSERT INTO publications (id, video_id, account_id, platform, status, scheduled_for, privacy, created_at, updated_at) VALUES ('pub_bare', ?1, ?2, 'tiktok', 'queued', ?3, 'public', ?3, ?3)",
    )
      .bind(videoId, accountId, new Date().toISOString())
      .run();
    const result = await publish("pub_bare");
    expect(result.status).toBe("failed");
    expect(str(result.error)).toMatch(/^No audience was chosen for this TikTok post/);
    expect(sent).toEqual([]);
  });

  it("sends a TikTok post again with the choices of its last attempt", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Again Tok", { accessToken: "tt-access" });
    const videoId = await approvedVideo(projectId);
    const tiktok = {
      privacy: "SELF_ONLY",
      allowComments: true,
      allowDuet: false,
      allowStitch: false,
      disclose: false,
      yourBrand: false,
      brandedContent: false,
    };
    const first = await queue(videoId, "tiktok", accountId, { tiktok, scheduledFor: "2099-01-01T00:00:00.000Z" });
    await env.DB.prepare("UPDATE publications SET status = 'failed' WHERE id = ?").bind(first).run();

    // "Try again" sends no choices. Far ahead, so the publish cron tests never pick it up.
    const again = await queue(videoId, "tiktok", accountId, { scheduledFor: "2099-01-01T00:00:00.000Z" });

    const stored = await env.DB.prepare("SELECT privacy, options_json FROM publications WHERE id = ?")
      .bind(again)
      .first<{ privacy: string; options_json: string }>();
    expect(stored?.privacy).toBe("private");
    expect(JSON.parse(stored?.options_json ?? "{}")).toEqual(tiktok);
  });

  it("refuses TikTok choices with no audience, or branded content as Only me", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Strict Tok", { accessToken: "tt-access" });
    const videoId = await approvedVideo(projectId);
    const send = (tiktok: JsonObject) =>
      api("POST", "/api/publications", { cookie: admin, body: { videoId, platforms: [{ platform: "tiktok", accountId, tiktok }] } });

    expect((await send({ allowComments: true })).json).toEqual({ error: "Choose who can see the TikTok post." });
    expect((await send({ privacy: "SELF_ONLY", disclose: true, brandedContent: true })).json).toEqual({
      error: 'Branded content cannot be "Only me" on TikTok. Choose another audience.',
    });
  });

  it("reads the TikTok account for the send dialog", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Info Tok", { accessToken: "tt-access" });
    mockFetch(PUBLISH, () =>
      json({
        data: {
          creator_nickname: "Octo",
          creator_username: "octo",
          creator_avatar_url: "https://p16.tiktokcdn.com/a.jpg",
          privacy_level_options: ["PUBLIC_TO_EVERYONE", "SELF_ONLY", "SOMETHING_NEW"],
          comment_disabled: true,
          max_video_post_duration_sec: 600,
        },
        error: { code: "ok" },
      }),
    );

    const creator = obj((await callJson("GET", `/api/social-accounts/${accountId}/tiktok-creator`, { cookie: member, env: testEnv })).creator);

    expect(sent.map(route)).toEqual([`POST ${PUBLISH}creator_info/query/`]);
    expect(creator).toEqual({
      nickname: "Octo",
      username: "octo",
      avatarUrl: "https://p16.tiktokcdn.com/a.jpg",
      privacyOptions: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
      commentDisabled: true,
      duetDisabled: false,
      stitchDisabled: false,
      maxDurationSec: 600,
    });
  });

  it("keeps TikTok's error code and message", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Broken Tok", { accessToken: "tt-bad" });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "tiktok", accountId, { tiktok: TT_EVERYONE });
    mockFetch(PUBLISH, () => json({ error: { code: "access_token_invalid", message: "The access token is invalid or not found in the request." } }, 401));

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${PUBLISH}creator_info/query/`]);
    expect({ status: result.status, error: result.error }).toMatchInlineSnapshot(`
      {
        "error": "TikTok creator info failed (401): access_token_invalid The access token is invalid or not found in the request.",
        "status": "failed",
      }
    `);
    expect((await accountOf(projectId, accountId)).status).toBe("error");
  });

  it("renews an expiring token with the rotating refresh token before posting", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Rotating Tok", { accessToken: "tt-old", refreshToken: "tt-refresh-1", expiresInSeconds: 60 });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "tiktok", accountId, { tiktok: TT_EVERYONE });
    mockFetch("https://open.tiktokapis.com/v2/oauth/token/", () =>
      json({ access_token: "tt-new", refresh_token: "tt-refresh-2", expires_in: 86400, scope: "user.info.basic,video.publish", open_id: "open-1" }),
    );
    // Stop after the renewal: the creator query fails with a server error.
    mockFetch(PUBLISH, () => json({ error: { code: "internal_error", message: "Something went wrong." } }, 500));

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual(["POST https://open.tiktokapis.com/v2/oauth/token/", `POST ${PUBLISH}creator_info/query/`]);
    expect(sent[0].headers["content-type"]).toBe("application/x-www-form-urlencoded");
    expect(form(sent[0])).toEqual({ client_key: "tiktok-key", client_secret: "tiktok-secret", grant_type: "refresh_token", refresh_token: "tt-refresh-1" });
    expect(sent[1].headers.authorization).toBe("Bearer tt-new");
    expect(result.error).toBe("TikTok creator info failed (500): internal_error Something went wrong.");
    const stored = await storedTokens(accountId);
    expect({ access: stored?.access_token_enc, refresh: stored?.refresh_token_enc }).toEqual({ access: "tt-new", refresh: "tt-refresh-2" });
  });

  it("trims a client key and secret pasted with a trailing line break", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "tiktok", "Pasted Tok", { accessToken: "tt-old", refreshToken: "tt-refresh-1", expiresInSeconds: 60 });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "tiktok", accountId, { tiktok: TT_EVERYONE });
    mockFetch("https://open.tiktokapis.com/v2/oauth/token/", () =>
      json({ access_token: "tt-new", refresh_token: "tt-refresh-2", expires_in: 86400, scope: "user.info.basic,video.publish", open_id: "open-1" }),
    );
    mockFetch(PUBLISH, () => json({ error: { code: "internal_error", message: "Something went wrong." } }, 500));

    await publish(publicationId, { ...testEnv, TIKTOK_CLIENT_KEY: "tiktok-key\n", TIKTOK_CLIENT_SECRET: " tiktok-secret\r\n" } as Env);

    expect(form(sent[0])).toMatchObject({ client_key: "tiktok-key", client_secret: "tiktok-secret" });
  });
});

describe("posting to Instagram", () => {
  const IG = "https://graph.instagram.com/v21.0/";

  it("creates a Reels container from a signed link, waits for it and publishes", { timeout: 30_000 }, async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "instagram", "octo gram", {
      accessToken: "ig-access",
      scope: "instagram_business_basic,instagram_business_content_publish",
    });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "instagram", accountId);
    mockFetch(IG, (r) => {
      if (r.url === `${IG}instagram-octo-gram/media`) return json({ id: "container-1" });
      if (r.url.startsWith(`${IG}container-1?`)) return json({ status_code: "FINISHED", id: "container-1" });
      if (r.url === `${IG}instagram-octo-gram/media_publish`) return json({ id: "media-1" });
      return json({ permalink: "https://www.instagram.com/reel/AbC123/", id: "media-1" });
    });

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([
      `POST ${IG}instagram-octo-gram/media`,
      `GET ${IG}container-1?fields=status_code&access_token=ig-access`,
      `POST ${IG}instagram-octo-gram/media_publish`,
      `GET ${IG}media-1?fields=permalink&access_token=ig-access`,
    ]);
    const container = JSON.parse(sent[0].body) as Record<string, unknown>;
    // On the address PUBLIC_ORIGIN names (the test value from vitest.config.ts), and the link works.
    const videoUrl = String(container.video_url);
    expect(videoUrl.startsWith(`${TEST_PUBLIC_ORIGIN}/api/dl/videos/${videoId}?exp=`)).toBe(true);
    expect(videoUrl).toMatch(/\?exp=\d+&sig=/);
    const fetched = await api("GET", videoUrl.slice(TEST_PUBLIC_ORIGIN.length));
    expect({ status: fetched.status, bytes: fetched.bytes }).toEqual({ status: 200, bytes: MP4 });
    expect(stable({ ...container, video_url: "<signed>" })).toMatchInlineSnapshot(`
      {
        "access_token": "ig-access",
        "caption": "Three hearts, really.

      #octopus",
        "is_ai_generated": false,
        "media_type": "REELS",
        "video_url": "<signed>",
      }
    `);
    expect(JSON.parse(sent[2].body)).toEqual({ creation_id: "container-1", access_token: "ig-access" });
    expect({ status: result.status, platformPostId: result.platformPostId, platformUrl: result.platformUrl }).toMatchInlineSnapshot(`
      {
        "platformPostId": "media-1",
        "platformUrl": "https://www.instagram.com/reel/AbC123/",
        "status": "posted",
      }
    `);
  });

  it("fails with the variable to set when PUBLIC_ORIGIN is missing, and calls nothing", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "instagram", "no origin", { accessToken: "ig-access" });
    const publicationId = await queue(await approvedVideo(projectId), "instagram", accountId);

    const ctx = createExecutionContext();
    const res = await app.fetch(
      new Request(`${ORIGIN}/api/publications/${publicationId}/publish`, { method: "POST", headers: { cookie: admin } }),
      { ...testEnv, PUBLIC_ORIGIN: "" },
      ctx,
    );
    await waitOnExecutionContext(ctx);
    const result = obj(((await res.json()) as JsonObject).publication);

    expect(sent).toEqual([]);
    expect({ status: result.status, error: result.error }).toEqual({
      status: "failed",
      error:
        'Posting to Instagram needs the dashboard\'s public https address. Set PUBLIC_ORIGIN under "vars" in wrangler.jsonc (or in .dev.vars) to it, for example https://your-dashboard.workers.dev.',
    });
    expect((await accountOf(projectId, accountId)).status).toBe("connected");
  });

  it("posts through graph.facebook.com for an account connected through a Facebook Page, and keeps Meta's error", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "instagram", "page gram", {
      accessToken: "page-token",
      scope: "via_facebook,instagram_basic,instagram_content_publish",
    });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "instagram", accountId);
    mockFetch("https://graph.facebook.com/v21.0/", () =>
      json({ error: { message: "(#10) The user is not an Instagram Business", type: "OAuthException", code: 10 } }, 400),
    );

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual(["POST https://graph.facebook.com/v21.0/instagram-page-gram/media"]);
    expect({ status: result.status, error: result.error }).toMatchInlineSnapshot(`
      {
        "error": "Instagram container failed (400): {"error":{"message":"(#10) The user is not an Instagram Business","type":"OAuthException","code":10}}",
        "status": "failed",
      }
    `);
  });

  it("renews a 60-day token in its last 10 days before posting", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "instagram", "old gram", { accessToken: "ig-old", expiresInSeconds: 86400 });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "instagram", accountId);
    mockFetch("https://graph.instagram.com/refresh_access_token", () => json({ access_token: "ig-new", token_type: "bearer", expires_in: 5184000 }));
    mockFetch(IG, () => new Response("Service unavailable", { status: 503 }));

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([
      "GET https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=ig-old",
      `POST ${IG}instagram-old-gram/media`,
    ]);
    expect(JSON.parse(sent[1].body)).toMatchObject({ access_token: "ig-new" });
    expect(result.error).toBe("Instagram container failed (503): Service unavailable");
    const stored = await storedTokens(accountId);
    expect(stored?.access_token_enc).toBe("ig-new");
    expect(Date.parse(stored?.token_expires_at ?? "") - Date.now()).toBeGreaterThan(59 * 86400 * 1000);
  });
});

describe("posting to Facebook", () => {
  const GRAPH = "https://graph.facebook.com/v21.0/";

  it("starts a Reels upload, streams the file, finishes and waits until it is published", { timeout: 30_000 }, async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "facebook", "Octo Page", { accessToken: "page-access" });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "facebook", accountId);
    mockFetch(`${GRAPH}facebook-Octo-Page/video_reels`, () => json({ video_id: "fb-video-1", success: true }), "POST");
    mockFetch("https://rupload.facebook.com/video-upload/v21.0/fb-video-1", () => json({ success: true }), "POST");
    mockFetch(`${GRAPH}fb-video-1?`, () =>
      json({
        status: { video_status: "ready", processing_phase: { status: "complete" }, publishing_phase: { status: "complete" } },
        permalink_url: "/reel/fb-video-1",
      }),
    );

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([
      `POST ${GRAPH}facebook-Octo-Page/video_reels`,
      "POST https://rupload.facebook.com/video-upload/v21.0/fb-video-1",
      `POST ${GRAPH}facebook-Octo-Page/video_reels`,
      `GET ${GRAPH}fb-video-1?fields=status,permalink_url&access_token=page-access`,
    ]);
    expect(JSON.parse(sent[0].body)).toEqual({ upload_phase: "start", access_token: "page-access" });
    expect(sent[1].headers).toMatchObject({
      authorization: "OAuth page-access",
      offset: "0",
      file_size: "24",
      "content-type": "application/octet-stream",
      "content-length": "24",
    });
    expect(sent[1].size).toBe(24);
    expect(JSON.parse(sent[2].body)).toMatchInlineSnapshot(`
      {
        "access_token": "page-access",
        "description": "The octopus has three.

      #octopus",
        "is_ai_generated": false,
        "title": "Three hearts",
        "upload_phase": "finish",
        "video_id": "fb-video-1",
        "video_state": "PUBLISHED",
      }
    `);
    expect({ status: result.status, platformPostId: result.platformPostId, platformUrl: result.platformUrl }).toMatchInlineSnapshot(`
      {
        "platformPostId": "fb-video-1",
        "platformUrl": "https://www.facebook.com/reel/fb-video-1",
        "status": "posted",
      }
    `);
  });

  it("keeps Facebook's error when the upload cannot start", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "facebook", "Gone Page", { accessToken: "page-expired" });
    const videoId = await approvedVideo(projectId);
    const publicationId = await queue(videoId, "facebook", accountId);
    mockFetch(GRAPH, () => json({ error: { message: "Error validating access token: Session has expired", type: "OAuthException", code: 190 } }, 400));

    const result = await publish(publicationId);

    expect(sent.map(route)).toEqual([`POST ${GRAPH}facebook-Gone-Page/video_reels`]);
    expect({ status: result.status, error: result.error, retryCount: result.retryCount }).toMatchInlineSnapshot(`
      {
        "error": "Facebook Reels start failed (400): {"error":{"message":"Error validating access token: Session has expired","type":"OAuthException","code":190}}",
        "retryCount": 1,
        "status": "failed",
      }
    `);
    const account = await accountOf(projectId, accountId);
    expect({ status: account.status, errorMessage: account.errorMessage }).toMatchInlineSnapshot(`
      {
        "errorMessage": "Facebook Reels start failed (400): {"error":{"message":"Error validating access token: Session has expired","type":"OAuthException","code":190}}",
        "status": "error",
      }
    `);
  });
});

describe("the publish cron", () => {
  it("posts the due publications, leaves future ones queued and fails the ones cut off mid-upload", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Cron Tube", { accessToken: "yt-cron" });
    const due = await queue(await approvedVideo(projectId, "Due video"), "youtube", accountId, { scheduledFor: "2020-01-01T00:00:00.000Z" });
    const later = await queue(await approvedVideo(projectId, "Later video"), "youtube", accountId, { scheduledFor: "2999-01-01T00:00:00.000Z" });
    const cutOff = await queue(await approvedVideo(projectId, "Cut off video"), "youtube", accountId, { scheduledFor: "2999-01-01T00:00:00.000Z" });
    // A Worker stopped mid-upload leaves its publication "posting" (no API makes that state).
    await env.DB.prepare("UPDATE publications SET status = 'posting', started_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 31 * 60_000).toISOString(), cutOff)
      .run();
    mockYouTubeUpload("yt-cron-1");

    expect(await runDuePublications(testEnv)).toEqual({ ran: 1, stuck: 1 });

    expect(sent.map(route)).toEqual([`POST ${YT_INIT}`, `PUT ${YT_SESSION}`]);
    expect(sent[0].headers.authorization).toBe("Bearer yt-cron");
    const states = await Promise.all(
      [due, later, cutOff].map(async (id) => {
        const p = obj((await apiOk("GET", `/api/publications/${id}`, { cookie: member })).publication);
        return { status: p.status, platformPostId: p.platformPostId, error: p.error, retryCount: p.retryCount };
      }),
    );
    expect(states).toMatchInlineSnapshot(`
      [
        {
          "error": "",
          "platformPostId": "yt-cron-1",
          "retryCount": 0,
          "status": "posted",
        },
        {
          "error": "",
          "platformPostId": null,
          "retryCount": 0,
          "status": "queued",
        },
        {
          "error": "The upload was cut off before it finished. Retry it.",
          "platformPostId": null,
          "retryCount": 1,
          "status": "failed",
        },
      ]
    `);
    expect(await runDuePublications(testEnv)).toEqual({ ran: 0, stuck: 0 });
  });
});

describe("reading YouTube stats", () => {
  // The channel's own figures and the comments, read after the video figures (video-stats-mcp.test.ts covers them).
  const mockChannelAndComments = () => {
    mockFetch("https://www.googleapis.com/youtube/v3/channels?", () =>
      json({ items: [{ statistics: { subscriberCount: "10", viewCount: "100", videoCount: "1" } }] }),
    );
    mockFetch("https://www.googleapis.com/youtube/v3/commentThreads?", () => json({ items: [] }));
  };

  async function postedVideo(projectId: string, accountId: string, ytId: string): Promise<string> {
    const publicationId = await queue(await approvedVideo(projectId, `Stats ${ytId}`), "youtube", accountId);
    mockYouTubeUpload(ytId);
    expect((await publish(publicationId)).status).toBe("posted");
    resetFetchMocks();
    sent = [];
    return publicationId;
  }

  it("stores the Data API and Analytics API numbers per publication", async () => {
    const project = await seedProject({ name: "Stats project" });
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Stats Tube", { accessToken: "yt-stats", expiresInSeconds: 3600 });
    const publicationId = await postedVideo(projectId, accountId, "yt-stats-1");
    mockFetch("https://www.googleapis.com/youtube/v3/videos?part=statistics", () =>
      json({ items: [{ id: "yt-stats-1", statistics: { viewCount: "1520", likeCount: "88", commentCount: "7" } }] }),
    );
    mockFetch("https://youtubeanalytics.googleapis.com/v2/reports?", () =>
      json({
        columnHeaders: [
          { name: "video" },
          { name: "shares" },
          { name: "estimatedMinutesWatched" },
          { name: "averageViewDuration" },
          { name: "averageViewPercentage" },
          { name: "subscribersGained" },
        ],
        rows: [["yt-stats-1", 12, 300, 21, 74.5, 3]],
      }),
    );
    mockChannelAndComments();

    const summary = await syncStats(testEnv, projectId);

    expect(summary).toEqual({ channels: 1, skipped: 0, videos: 1, errors: [] });
    expect(sent.map((s) => s.url.split("?")[0])).toEqual([
      "https://www.googleapis.com/youtube/v3/videos",
      "https://youtubeanalytics.googleapis.com/v2/reports",
      "https://www.googleapis.com/youtube/v3/commentThreads",
      "https://www.googleapis.com/youtube/v3/channels",
    ]);
    expect(sent[0].url).toBe("https://www.googleapis.com/youtube/v3/videos?part=statistics&id=yt-stats-1");
    expect(sent[0].headers.authorization).toBe("Bearer yt-stats");
    const today = new Date().toISOString().slice(0, 10);
    expect(query(sent[1])).toEqual({
      ids: "channel==MINE",
      startDate: today,
      endDate: today,
      metrics: "shares,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained",
      dimensions: "video",
      filters: "video==yt-stats-1",
      sort: "-estimatedMinutesWatched",
      maxResults: "1",
    });
    expect(sent[1].headers.authorization).toBe("Bearer yt-stats");

    const report = await apiOk("GET", `/api/analytics?project=${projectId}`, { cookie: member });
    const row = obj(arr(report.rows)[0]);
    expect(row.publicationId).toBe(publicationId);
    expect(stable({ ...row, publicationId: "<pub>", videoId: "<vid>" })).toMatchInlineSnapshot(`
      {
        "accountName": "Stats Tube",
        "avgViewDuration": 21,
        "avgViewPercentage": 74.5,
        "comments": 7,
        "fetchedAt": "<time>",
        "hasPoster": false,
        "likes": 88,
        "minutesWatched": 300,
        "missingSince": null,
        "platform": "youtube",
        "postedAt": "<time>",
        "privacy": "public",
        "projectId": "<prj-id>",
        "projectName": "Stats project",
        "publicationId": "<pub>",
        "shares": 12,
        "subscribersGained": 3,
        "title": "Stats yt-stats-1",
        "url": "https://www.youtube.com/shorts/yt-stats-1",
        "videoId": "<vid>",
        "views": 1520,
        "viewsWeekAgo": null,
      }
    `);
    expect(stable(arr(report.channels))).toMatchInlineSnapshot(`
      [
        {
          "error": "",
          "id": "<soc-id>",
          "name": "Stats Tube",
          "platform": "youtube",
          "projectId": "<prj-id>",
          "projectName": "Stats project",
          "syncedAt": "<time>",
        },
      ]
    `);
    expect(arr(report.series)).toEqual([{ p: publicationId, d: today, v: 1520, l: 88, c: 7 }]);
  });

  it("keeps the live numbers and records why the Analytics API failed, and skips a channel read recently", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Half Tube", { accessToken: "yt-half" });
    await postedVideo(projectId, accountId, "yt-half-1");
    await postedVideo(projectId, accountId, "yt-gone-1");
    mockFetch("https://www.googleapis.com/youtube/v3/videos?part=statistics", () => json({ items: [{ id: "yt-half-1", statistics: { viewCount: "40" } }] }));
    mockFetch(
      "https://youtubeanalytics.googleapis.com/v2/reports?",
      () =>
        new Response(
          '{"error":{"code":403,"message":"YouTube Analytics API has not been used in project 123 before or it is disabled.","status":"PERMISSION_DENIED"}}',
          { status: 403 },
        ),
    );
    mockChannelAndComments();

    const summary = await syncStats(testEnv, projectId);

    expect(stable(summary)).toMatchInlineSnapshot(`
      {
        "channels": 1,
        "errors": [
          {
            "account": "Half Tube",
            "error": "YouTube Analytics API 403. Enable "YouTube Analytics API" in Google Cloud (APIs & Services → Library). {"error":{"code":403,"message":"YouTube Analytics API has not been used in project 123 before or it is disabled.","status":"PERMISSION_DENIED"}}",
          },
        ],
        "skipped": 0,
        "videos": 1,
      }
    `);
    expect(sent[0].url).toBe("https://www.googleapis.com/youtube/v3/videos?part=statistics&id=yt-half-1,yt-gone-1");
    const report = await apiOk("GET", `/api/analytics?project=${projectId}`, { cookie: member });
    expect(arr(report.rows).map((r) => ({ views: obj(r).views, shares: obj(r).shares }))).toEqual([
      { views: 40, shares: null },
      { views: null, shares: null },
    ]);
    expect(obj(arr(report.channels)[0]).error).toBe(summary.errors[0].error);

    sent = [];
    expect(await syncStats(testEnv, projectId, 60_000)).toEqual({ channels: 0, skipped: 1, videos: 0, errors: [] });
    expect(sent).toEqual([]);
  });

  it("tags a video gone from YouTube instead of reporting the channel as failing, and clears the tag when it comes back", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Gone Tube", { accessToken: "yt-gone" });
    await postedVideo(projectId, accountId, "yt-up-2");
    await postedVideo(projectId, accountId, "yt-gone-2");
    const youtubeReturns = (ids: string[]) => {
      resetFetchMocks();
      mockFetch("https://www.googleapis.com/youtube/v3/videos?part=statistics", () =>
        json({ items: ids.map((id) => ({ id, statistics: { viewCount: "40" } })) }),
      );
      mockFetch("https://youtubeanalytics.googleapis.com/v2/reports?", () => json({ columnHeaders: [], rows: [] }));
      mockChannelAndComments();
    };
    const tags = async () =>
      arr((await apiOk("GET", `/api/analytics?project=${projectId}`, { cookie: member })).rows).map((r) => ({
        views: obj(r).views,
        missing: obj(r).missingSince !== null,
      }));

    youtubeReturns(["yt-up-2"]);
    expect(await syncStats(testEnv, projectId)).toEqual({ channels: 1, skipped: 0, videos: 1, errors: [] });
    expect(await tags()).toEqual([
      { views: 40, missing: false },
      { views: null, missing: true },
    ]);
    const report = await apiOk("GET", `/api/analytics?project=${projectId}`, { cookie: member });
    expect(obj(arr(report.channels)[0]).error).toBe("");

    // Made public again: the next read finds it and the tag goes.
    youtubeReturns(["yt-up-2", "yt-gone-2"]);
    expect((await syncStats(testEnv, projectId)).videos).toBe(2);
    expect(await tags()).toEqual([
      { views: 40, missing: false },
      { views: 40, missing: false },
    ]);
  });

  it("records a channel whose token cannot be renewed and goes on", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "youtube", "Revoked Tube", { accessToken: "yt-revoked", refreshToken: "yt-dead", expiresInSeconds: 3600 });
    await postedVideo(projectId, accountId, "yt-revoked-1");
    // Make the stored token expire, as time would.
    await env.DB.prepare("UPDATE social_accounts SET token_expires_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 60_000).toISOString(), accountId)
      .run();
    mockFetch("https://oauth2.googleapis.com/token", () => json({ error: "invalid_grant", error_description: "Token has been expired or revoked." }, 400));

    const summary = await syncStats(testEnv, projectId);

    expect(sent.map(route)).toEqual(["POST https://oauth2.googleapis.com/token"]);
    expect(stable(summary)).toMatchInlineSnapshot(`
      {
        "channels": 1,
        "errors": [
          {
            "account": "Revoked Tube",
            "error": "Could not renew the Google token. Reconnect the account with Google. Google token request failed (400): Token has been expired or revoked.",
          },
        ],
        "skipped": 0,
        "videos": 0,
      }
    `);
    const stored = await storedTokens(accountId);
    expect({ status: stored?.status, error: stored?.error_message }).toMatchInlineSnapshot(`
      {
        "error": "Could not renew the Google token: Google token request failed (400): Token has been expired or revoked. Reconnect the account with Google.",
        "status": "error",
      }
    `);
  });
});

describe("renewing idle tokens", () => {
  it("renews Instagram tokens near expiry and TikTok tokens unused for a week", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const instagram = await addAccount(projectId, "instagram", "idle gram", { accessToken: "ig-idle", expiresInSeconds: 5 * 86400 });
    const tiktok = await addAccount(projectId, "tiktok", "Idle Tok", { accessToken: "tt-idle", refreshToken: "tt-idle-refresh", expiresInSeconds: 86400 });
    const fresh = await addAccount(projectId, "tiktok", "Fresh Tok", { accessToken: "tt-fresh", refreshToken: "tt-fresh-refresh", expiresInSeconds: 86400 });
    // Nothing touched the TikTok account for eight days.
    await env.DB.prepare("UPDATE social_accounts SET updated_at = ? WHERE id = ?")
      .bind(new Date(Date.now() - 8 * 86400_000).toISOString(), tiktok)
      .run();
    mockFetch("https://graph.instagram.com/refresh_access_token", () => json({ access_token: "ig-renewed", expires_in: 5184000 }));
    mockFetch("https://open.tiktokapis.com/v2/oauth/token/", () =>
      json({ access_token: "tt-renewed", refresh_token: "tt-idle-refresh-2", expires_in: 86400, scope: "user.info.basic,video.publish" }),
    );

    expect(await renewIdleTokens(testEnv)).toEqual({ renewed: 2, failed: 0 });

    expect(sent.map((s) => `${s.method} ${s.url.split("?")[0]}`).sort()).toEqual([
      "GET https://graph.instagram.com/refresh_access_token",
      "POST https://open.tiktokapis.com/v2/oauth/token/",
    ]);
    expect(form(sent.find((s) => s.method === "POST") as Sent)).toEqual({
      client_key: "tiktok-key",
      client_secret: "tiktok-secret",
      grant_type: "refresh_token",
      refresh_token: "tt-idle-refresh",
    });
    expect((await storedTokens(instagram))?.access_token_enc).toBe("ig-renewed");
    const renewed = await storedTokens(tiktok);
    expect({ access: renewed?.access_token_enc, refresh: renewed?.refresh_token_enc }).toEqual({ access: "tt-renewed", refresh: "tt-idle-refresh-2" });
    expect((await storedTokens(fresh))?.access_token_enc).toBe("tt-fresh");
  });

  it("marks an account whose renewal is refused and counts it as failed", async () => {
    const project = await seedProject();
    const projectId = str(project.id);
    const accountId = await addAccount(projectId, "instagram", "dead gram", { accessToken: "ig-dead", expiresInSeconds: 86400 });
    mockFetch("https://graph.instagram.com/refresh_access_token", () =>
      json({ error: { message: "Error validating access token: Session has expired", code: 190 } }, 400),
    );

    expect(await renewIdleTokens(testEnv)).toEqual({ renewed: 0, failed: 1 });
    const stored = await storedTokens(accountId);
    expect({ status: stored?.status, error: stored?.error_message }).toMatchInlineSnapshot(`
      {
        "error": "Could not renew the Instagram token: Instagram token refresh failed (400): Error validating access token: Session has expired Reconnect the account with Instagram.",
        "status": "error",
      }
    `);
  });
});

describe("OAuth callbacks", () => {
  function oauthCookie(res: Response): { cookie: string; state: string } {
    const cookie = cookieFrom(res.headers, "vf_oauth");
    const state = new URL(res.headers.get("location") ?? "").searchParams.get("state") ?? "";
    expect(cookie.split("=")[1].split(".")[0]).toBe(state);
    return { cookie, state };
  }

  it("connects a YouTube channel for an admin after Google sign-in", async () => {
    const project = await seedProject({ name: "Google project" });
    const projectId = str(project.id);
    const start = await call("GET", `/api/social-accounts/google/connect?project=${projectId}`, { cookie: admin });
    expect(start.status).toBe(302);
    const location = new URL(start.headers.get("location") ?? "");
    expect(`${location.origin}${location.pathname}`).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(stable({ ...Object.fromEntries(location.searchParams), state: "<state>" })).toMatchInlineSnapshot(`
      {
        "access_type": "offline",
        "client_id": "google-client",
        "include_granted_scopes": "true",
        "prompt": "consent",
        "redirect_uri": "https://videos.test/api/oauth/google/callback",
        "response_type": "code",
        "scope": "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly",
        "state": "<state>",
      }
    `);
    const { cookie, state } = oauthCookie(start);
    expect(cookie).toBe(`vf_oauth=${state}.p.${projectId}`);

    mockFetch("https://oauth2.googleapis.com/token", () =>
      json({
        access_token: "g-access",
        refresh_token: "g-refresh",
        expires_in: 3599,
        scope: "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
      }),
    );
    mockFetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", () =>
      json({ items: [{ id: "UC-octo", snippet: { title: "Octo Tube" } }] }),
    );

    const back = await call("GET", `/api/oauth/google/callback?state=${state}&code=google-code`, { cookie: `${admin}; ${cookie}` });

    expect(back.status).toBe(302);
    expect(back.headers.get("location")).toBe(`/projects/${projectId}/distribution?connected=youtube&channel=Octo%20Tube&warn=analytics`);
    expect(back.headers.get("set-cookie")).toBe("vf_oauth=; Path=/api/oauth; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    expect(sent.map(route)).toEqual(["POST https://oauth2.googleapis.com/token", "GET https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true"]);
    expect(form(sent[0])).toEqual({
      client_id: "google-client",
      client_secret: "google-secret",
      code: "google-code",
      grant_type: "authorization_code",
      redirect_uri: `${ORIGIN}/api/oauth/google/callback`,
    });
    expect(sent[1].headers.authorization).toBe("Bearer g-access");

    const accounts = arr((await apiOk("GET", `/api/social-accounts?project=${projectId}`, { cookie: admin })).accounts);
    expect(stable(accounts)).toMatchInlineSnapshot(`
      [
        {
          "canRefresh": true,
          "connectedAt": "<time>",
          "connectedBy": "Ada Admin",
          "createdAt": "<time>",
          "displayName": "Octo Tube",
          "errorMessage": "",
          "id": "<soc-id>",
          "platform": "youtube",
          "platformAccountId": "UC-octo",
          "projectId": "<prj-id>",
          "projectName": "Google project",
          "scope": "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly",
          "status": "connected",
          "tokenExpiresAt": "<time>",
          "updatedAt": "<time>",
        },
      ]
    `);
    const stored = await storedTokens(str(obj(accounts[0]).id));
    expect({ access: stored?.access_token_enc, refresh: stored?.refresh_token_enc }).toEqual({ access: "g-access", refresh: "g-refresh" });
  });

  it("connects a channel through a connect link and counts the use, and refuses a Google account without a refresh token", async () => {
    const project = await seedProject({ name: "Link project" });
    const projectId = str(project.id);
    const created = await apiOk("POST", "/api/connect-links", { cookie: admin, body: { projectId, label: "For Sam" } });
    const token = str(created.url).split("/").pop() ?? "";

    const start = await call("GET", `/api/connect/${token}/start`);
    expect(start.status).toBe(302);
    const { cookie, state } = oauthCookie(start);
    expect(cookie).toBe(`vf_oauth=${state}.i.${token}`);

    let exchanges = 0;
    mockFetch("https://oauth2.googleapis.com/token", () =>
      ++exchanges === 1
        ? json({ access_token: "g-no-refresh", expires_in: 3599, scope: "https://www.googleapis.com/auth/youtube.upload" })
        : json({
            access_token: "g-link",
            refresh_token: "g-link-refresh",
            expires_in: 3599,
            scope:
              "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly",
          }),
    );
    mockFetch("https://www.googleapis.com/youtube/v3/channels", () => json({ items: [{ id: "UC-sam", snippet: { title: "Sam's Channel" } }] }));

    const refused = await call("GET", `/api/oauth/google/callback?state=${state}&code=first`, { cookie });
    expect(decodeURIComponent(refused.headers.get("location") ?? "")).toBe(
      `/connect/${token}?oauth_error=Google did not return a refresh token. Remove Videos Factory's access at myaccount.google.com/permissions and connect again.`,
    );

    const back = await call("GET", `/api/oauth/google/callback?state=${state}&code=second`, { cookie });
    expect(back.headers.get("location")).toBe(`/connect/${token}?connected=youtube&channel=Sam's%20Channel`);
    const accounts = arr((await apiOk("GET", `/api/social-accounts?project=${projectId}`, { cookie: admin })).accounts);
    expect(accounts.map((a) => ({ name: obj(a).displayName, by: obj(a).connectedBy, status: obj(a).status }))).toEqual([
      { name: "Sam's Channel", by: "Connect link: For Sam", status: "connected" },
    ]);
    const link = obj(arr((await apiOk("GET", `/api/connect-links?project=${projectId}`, { cookie: admin })).links)[0]);
    expect(link.useCount).toBe(1);
  });

  it("connects a TikTok account after TikTok sign-in", async () => {
    const project = await seedProject({ name: "TikTok project" });
    const projectId = str(project.id);
    const start = await call("GET", `/api/social-accounts/tiktok/connect?project=${projectId}`, { cookie: admin });
    const location = new URL(start.headers.get("location") ?? "");
    expect(`${location.origin}${location.pathname}`).toBe("https://www.tiktok.com/v2/auth/authorize/");
    expect(stable({ ...Object.fromEntries(location.searchParams), state: "<state>" })).toMatchInlineSnapshot(`
      {
        "client_key": "tiktok-key",
        "redirect_uri": "https://videos.test/api/oauth/tiktok/callback",
        "response_type": "code",
        "scope": "user.info.basic,video.publish",
        "state": "<state>",
      }
    `);
    const { cookie, state } = oauthCookie(start);

    mockFetch("https://open.tiktokapis.com/v2/oauth/token/", () =>
      json({ access_token: "tt-oauth", refresh_token: "tt-oauth-refresh", expires_in: 86400, scope: "user.info.basic,video.publish", open_id: "open-tt" }),
    );
    mockFetch("https://open.tiktokapis.com/v2/user/info/", () =>
      json({ data: { user: { open_id: "open-tt", display_name: "Octo Tok" } }, error: { code: "ok" } }),
    );

    const back = await call("GET", `/api/oauth/tiktok/callback?state=${state}&code=tt-code`, { cookie: `${admin}; ${cookie}` });

    expect(back.headers.get("location")).toBe(`/projects/${projectId}/distribution?connected=tiktok&channel=Octo%20Tok`);
    expect(sent.map(route)).toEqual([
      "POST https://open.tiktokapis.com/v2/oauth/token/",
      "GET https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name",
    ]);
    expect(form(sent[0])).toEqual({
      client_key: "tiktok-key",
      client_secret: "tiktok-secret",
      code: "tt-code",
      grant_type: "authorization_code",
      redirect_uri: `${ORIGIN}/api/oauth/tiktok/callback`,
    });
    expect(sent[1].headers.authorization).toBe("Bearer tt-oauth");
    const accounts = arr((await apiOk("GET", `/api/social-accounts?project=${projectId}`, { cookie: admin })).accounts);
    expect(accounts.map((a) => ({ platform: obj(a).platform, name: obj(a).displayName, id: obj(a).platformAccountId, canRefresh: obj(a).canRefresh }))).toEqual(
      [{ platform: "tiktok", name: "Octo Tok", id: "open-tt", canRefresh: true }],
    );
  });

  it("adds each Facebook Page and its Instagram account after Facebook sign-in", async () => {
    const project = await seedProject({ name: "Meta project" });
    const projectId = str(project.id);
    const start = await call("GET", `/api/social-accounts/facebook/connect?project=${projectId}`, { cookie: admin });
    const { cookie, state } = oauthCookie(start);
    const GRAPH = "https://graph.facebook.com/v21.0/";
    mockFetch(`${GRAPH}oauth/access_token`, (r) => json({ access_token: r.url.includes("fb_exchange_token") ? "fb-long" : "fb-short" }));
    mockFetch(`${GRAPH}me/accounts`, () =>
      json({
        data: [
          {
            id: "page-1",
            name: "Octo Page",
            access_token: "page-1-token",
            tasks: ["CREATE_CONTENT"],
            instagram_business_account: { id: "ig-1", username: "octo" },
          },
          { id: "page-2", name: "Read-only Page", access_token: "page-2-token", tasks: ["ANALYZE"] },
        ],
      }),
    );
    mockFetch(`${GRAPH}me/permissions`, () =>
      json({
        data: [
          "pages_show_list",
          "pages_read_engagement",
          "pages_manage_posts",
          "read_insights",
          "instagram_basic",
          "instagram_content_publish",
          "instagram_manage_insights",
        ]
          .map((permission) => ({ permission, status: "granted" }))
          .concat([{ permission: "business_management", status: "declined" }]),
      }),
    );

    const back = await call("GET", `/api/oauth/facebook/callback?state=${state}&code=fb-code`, { cookie: `${admin}; ${cookie}` });

    expect(back.headers.get("location")).toBe(`/projects/${projectId}/distribution?connected=facebook&channel=Octo%20Page%2C%20%40octo`);
    expect(sent.map((s) => s.url.split("?")[0])).toEqual([
      `${GRAPH}oauth/access_token`,
      `${GRAPH}oauth/access_token`,
      `${GRAPH}me/accounts`,
      `${GRAPH}me/permissions`,
    ]);
    expect(query(sent[0])).toEqual({
      client_id: "meta-app",
      client_secret: "meta-secret",
      redirect_uri: `${ORIGIN}/api/oauth/facebook/callback`,
      code: "fb-code",
    });
    expect(query(sent[1])).toEqual({ grant_type: "fb_exchange_token", client_id: "meta-app", client_secret: "meta-secret", fb_exchange_token: "fb-short" });
    expect(query(sent[2])).toEqual({ fields: "id,name,access_token,tasks,instagram_business_account{id,username}", limit: "100", access_token: "fb-long" });
    const accounts = arr((await apiOk("GET", `/api/social-accounts?project=${projectId}`, { cookie: admin })).accounts);
    expect(accounts.map((a) => ({ platform: obj(a).platform, name: obj(a).displayName, id: obj(a).platformAccountId, scope: obj(a).scope })))
      .toMatchInlineSnapshot(`
      [
        {
          "id": "page-1",
          "name": "Octo Page",
          "platform": "facebook",
          "scope": "pages_show_list,pages_read_engagement,pages_manage_posts,read_insights",
        },
        {
          "id": "ig-1",
          "name": "@octo",
          "platform": "instagram",
          "scope": "via_facebook,instagram_basic,instagram_content_publish,instagram_manage_insights",
        },
      ]
    `);
  });

  it("sends a callback with a stale state back with an error and calls nothing", async () => {
    const project = await seedProject();
    const start = await call("GET", `/api/social-accounts/tiktok/connect?project=${str(project.id)}`, { cookie: admin });
    const { cookie } = oauthCookie(start);
    const back = await call("GET", "/api/oauth/tiktok/callback?state=older&code=tt-code", { cookie: `${admin}; ${cookie}` });
    expect(stable(decodeURIComponent(back.headers.get("location") ?? ""))).toMatchInlineSnapshot(
      `"/projects/<prj-id>/distribution?oauth_error=This was an older sign-in attempt. Click Connect again and finish only the newest one."`,
    );
    expect(sent).toEqual([]);
  });
});
