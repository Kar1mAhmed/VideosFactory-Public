// The job side of voiceovers and footage made on Modal (Modal mocked): starting a job, the signed
// links the job uploads its word timings, files and verdicts through, and reading them back. Also
// ElevenLabs voice lookup (mocked) and the direct-upload "complete" link of a video.
import { env } from "cloudflare:test";
import { beforeAll, describe, expect, it } from "vitest";
import { signLink } from "../../src/worker/features/settings";
import { signIn } from "../helpers/auth";
import { blockedRequests, mockFetch } from "../helpers/fetch-mock";
import { mp3Bytes, pngBytes } from "../helpers/files";
import { ORIGIN, api, apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";
import { seedProject } from "../helpers/seed";

const MODAL = "https://ws--vf-tts-web.us-east.modal.run";
const FOOTAGE = "https://ws--vf-footage-web.us-east.modal.run";

let admin = "";
let member = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  await apiOk("POST", "/api/keys", { cookie: admin, body: { provider: "modal", name: "pool1", value: `${MODAL}#wk-1.ws-2` } });
});

/** A signed link to /api/dl/<path>/<id><suffix>, the way the Worker signs the job's links. */
async function link(purpose: string, path: string, id: string, suffix = ""): Promise<string> {
  const url = await signLink(env, { origin: ORIGIN, purpose, id, minutes: 120, path });
  return url.slice(ORIGIN.length).replace(`/${path}/${id}?`, `/${path}/${id}${suffix}?`);
}

async function startVoiceover(): Promise<string> {
  mockFetch(`${MODAL}/credit`, () => Response.json({ credit_usd: 30, spent_usd: 5, left_usd: 25, month: "2026-12" }), "GET");
  mockFetch(`${MODAL}/jobs`, () => Response.json({ call_id: "fc-voice-1" }), "POST");
  const project = await seedProject({ name: "English voice project", language: "en" });
  const reply = await apiOk("POST", "/api/voiceovers/generate", { cookie: member, body: { project: str(project.id), title: "Take 1", text: "One.\nTwo." } });
  const vo = obj(reply.voiceover);
  expect(vo).toMatchObject({ provider: "modal", jobStatus: "running", jobAccount: "pool1", hasWords: false, voiceId: "en-f" });
  return str(vo.id);
}

describe("voiceovers on the local voice models", () => {
  it("stores the word timings once, serves them signed and in the dashboard, and is ready once the MP3 arrives", async () => {
    const id = await startVoiceover();
    const words = {
      words: [
        ["One.", 0, 0.4],
        ["Two.", 0.6, 1.1],
      ],
      duration: 1.25,
    };

    const put = await link("words", "voiceovers", id, "/words");
    expect(await apiOk("PUT", put, { body: JSON.stringify(words) })).toEqual({ ok: true, words: 2 });
    const again = await api("PUT", put, { body: JSON.stringify(words) });
    expect(again.status).toBe(409);
    expect(again.json).toEqual({ error: "The word timings for this voiceover are already stored." });

    const signedGet = await api("GET", await link("get-words", "voiceovers", id, "/words"));
    expect(signedGet.status).toBe(200);
    expect(signedGet.headers.get("content-disposition")).toBe(`attachment; filename="${id}.words.json"`);
    expect(JSON.parse(signedGet.text)).toEqual(words);

    const inline = await api("GET", `/api/voiceovers/${id}/words`, { cookie: member });
    expect(inline.status).toBe(200);
    expect(inline.headers.get("content-disposition")).toBeNull();
    expect(inline.headers.get("cache-control")).toBe("private, max-age=3600");
    expect((await api("GET", `/api/voiceovers/${id}/words?download=1`, { cookie: member })).headers.get("content-disposition")).toBe(
      `attachment; filename="${id}.words.json"`,
    );

    // The words carried the length; the MP3 upload then marks the job ready.
    expect(obj((await apiOk("GET", `/api/voiceovers/${id}`, { cookie: member })).voiceover)).toMatchObject({
      durationMs: 1250,
      hasWords: true,
      jobStatus: "running",
    });
    await apiOk("PUT", await link("put", "voiceovers", id), { body: mp3Bytes(), headers: { "content-type": "audio/mpeg" } });
    expect(obj((await apiOk("GET", `/api/voiceovers/${id}`, { cookie: member })).voiceover)).toMatchObject({ hasFile: true, jobStatus: "ready", jobError: "" });
  });

  it("refuses words without a words list, and a link signed for another purpose", async () => {
    const id = await startVoiceover();
    const bad = await api("PUT", await link("words", "voiceovers", id, "/words"), { body: JSON.stringify({ text: "no words" }) });
    expect(bad.status).toBe(400);
    expect(bad.json).toEqual({ error: 'Send {"words": [[text, start, end], ...]}.' });
    expect((await api("PUT", await link("get-words", "voiceovers", id, "/words"), { body: "{}" })).status).toBe(403);
    const none = await api("GET", `/api/voiceovers/${id}/words`, { cookie: member });
    expect(none.status).toBe(404);
    expect(none.json).toEqual({ error: "This voiceover has no word timings." });
  });

  it("records the job's failure, with a default reason, and only while the job runs", async () => {
    const id = await startVoiceover();
    const failLink = await link("fail", "voiceovers", id, "/fail");
    expect(await apiOk("POST", failLink, { body: { error: "GPU ran out of memory" } })).toEqual({ ok: true });
    expect(obj((await apiOk("GET", `/api/voiceovers/${id}`, { cookie: member })).voiceover)).toMatchObject({
      jobStatus: "failed",
      jobError: "GPU ran out of memory",
    });
    // A second verdict does not overwrite the first.
    await apiOk("POST", failLink, { body: {} });
    expect(obj((await apiOk("GET", `/api/voiceovers/${id}`, { cookie: member })).voiceover)).toMatchObject({ jobError: "GPU ran out of memory" });

    const other = await startVoiceover();
    await apiOk("POST", await link("fail", "voiceovers", other, "/fail"), { body: {} });
    expect(obj((await apiOk("GET", `/api/voiceovers/${other}`, { cookie: member })).voiceover)).toMatchObject({
      jobError: "The voice job failed without a reason.",
    });
    // The fail link is signed for "fail" only.
    expect((await api("POST", await link("words", "voiceovers", other, "/fail"), { body: {} })).status).toBe(403);
  });

  it("fails the voiceover when no Modal account takes the job", async () => {
    mockFetch(`${MODAL}/credit`, () => Response.json({ credit_usd: 30, spent_usd: 5, left_usd: 25, month: "2026-12" }), "GET");
    mockFetch(`${MODAL}/jobs`, () => Response.json({ detail: "busy" }, { status: 503 }), "POST");
    const project = await seedProject({ name: "Busy voice project", language: "en" });
    const res = await api("POST", "/api/voiceovers/generate", { cookie: member, body: { project: str(project.id), title: "Take 1", text: "One." } });
    expect(res.status).toBe(502);
    expect(res.json).toEqual({ error: "No Modal account took the job. pool1: answered 503: busy" });
  });
});

describe("footage jobs", () => {
  async function startStills(): Promise<string> {
    mockFetch(`${FOOTAGE}/jobs`, () => Response.json({ call_id: "fc-footage-1" }), "POST");
    mockFetch(`${FOOTAGE}/credit`, () => Response.json({ credit_usd: 30, spent_usd: 12, left_usd: 18, month: "2026-12" }), "GET");
    const project = await seedProject({ name: "Dark project" });
    const reply = await mcpOk("generate_stills", {
      project: str(project.id),
      title: "chapel",
      look: "LOOK",
      shots: { chapel: "A flooded chapel." },
      seeds: [11, 22],
    });
    expect(reply).toContain("(2 stills) on Modal account pool1");
    const activity = arr((await apiOk("GET", `/api/activity?project=${str(project.id)}`, { cookie: admin })).activity);
    expect(activity.map((a) => obj(a).summary)).toContain("Started 2 generated stills");
    return idsIn(reply, "ftg")[0];
  }

  it("takes each file, serves it signed, and is ready when every expected file arrived", async () => {
    const job = await startStills();
    const put = await link("footage-put", "footage", job, "/chapel-s11.png");
    const stored = await apiOk("PUT", put, { body: pngBytes() });
    expect(stored).toEqual({ ok: true, name: "chapel-s11.png", size: pngBytes().byteLength, contentType: "image/png" });
    // A retried upload of the same name replaces the entry instead of adding one.
    await apiOk("PUT", put, { body: pngBytes() });

    const got = await api("GET", await link("footage-get", "footage", job, "/chapel-s11.png"));
    expect(got.status).toBe(200);
    expect(got.headers.get("content-type")).toBe("image/png");
    expect(got.headers.get("content-disposition")).toBe('attachment; filename="chapel-s11.png"');
    expect(got.bytes).toEqual(pngBytes());
    const missing = await api("GET", await link("footage-get", "footage", job, "/chapel-s22.png"));
    expect(missing.status).toBe(404);
    expect(missing.json).toEqual({ error: "That file is not in this job." });
    expect((await api("PUT", await link("footage-put", "footage", job, "/Bad Name.png"), { body: pngBytes() })).status).toBe(400);

    // One of two files: done turns it failed, with the count.
    const done = await link("footage-done", "footage", job, "/done");
    expect(await apiOk("POST", done)).toEqual({ ok: true, status: "failed" });
    expect(await mcpOk("get_footage", { job })).toContain("1 of 2 files\n- Error: The job ended with 1 of 2 files.");

    // The late second file and a second done: ready, and the error is cleared.
    await apiOk("PUT", await link("footage-put", "footage", job, "/chapel-s22.png"), { body: pngBytes() });
    expect(await apiOk("POST", done)).toEqual({ ok: true, status: "ready" });
    const status = await mcpOk("get_footage", { job });
    expect(status).toContain("- Status: **ready** on Modal account pool1; 2 of 2 files");
    expect(status).toContain("call generate_takes with `stills_job:");

    const finished = await api("PUT", put, { body: pngBytes() });
    expect(finished.status).toBe(409);
    expect(finished.json).toEqual({ error: "This job is finished." });
  });

  it("records a failure reported by the job", async () => {
    const job = await startStills();
    expect(await apiOk("POST", await link("footage-fail", "footage", job, "/fail"), { body: {} })).toEqual({ ok: true });
    expect(await mcpOk("get_footage", { job })).toContain("- Error: The footage job failed without a reason.");
    expect((await api("POST", await link("footage-done", "footage", job, "/fail"), { body: {} })).status).toBe(403);
  });

  it("sends FLUX unless the session names Z-Image, and an action take as action", async () => {
    const sent: string[] = [];
    mockFetch(`${FOOTAGE}/credit`, () => Response.json({ left_usd: 18 }), "GET");
    mockFetch(
      `${FOOTAGE}/jobs`,
      (r) => {
        sent.push(String((JSON.parse(r.body ?? "{}") as { model?: string }).model));
        return Response.json({ call_id: "fc-footage-2" });
      },
      "POST",
    );
    const project = await seedProject({ name: "Pick project" });
    await mcpOk("generate_stills", { project: str(project.id), look: "LOOK", shots: { door: "A red door." }, seeds: [1] });
    await mcpOk("generate_stills", { project: str(project.id), look: "LOOK", shots: { spire: "A spire." }, seeds: [1], model: "zimage" });
    expect(sent).toEqual(["flux", "zimage"]);
  });

  it("skips an account with less than $1 of Modal credit left, and says so when none has enough", async () => {
    mockFetch(`${FOOTAGE}/credit`, () => Response.json({ credit_usd: 30, spent_usd: 29.4, left_usd: 0.6, month: "2026-12" }), "GET");
    mockFetch(`${FOOTAGE}/jobs`, () => Response.json({ call_id: "never" }), "POST");
    const project = await seedProject({ name: "Broke project" });
    const res = await mcpCall("generate_stills", { project: str(project.id), look: "LOOK", shots: { moth: "A moth." }, seeds: [1] });
    expect(res.isError).toBe(true);
    expect(res.text).toBe("No Modal account took the job. pool1: only $0.60 of this month's Modal credit is left (a job needs at least $1)");
  });

  it("reports each Modal account's usage this month, marking one below $1 and one that cannot be read", async () => {
    // Responses are made inside the handler: workerd refuses a Response created in another request's context.
    const answers = [
      () => Response.json({ credit_usd: 30, spent_usd: 23.4, left_usd: 6.6, month: "2026-12", credit_source: "assumed" }),
      () => Response.json({ credit_usd: 30, spent_usd: 29.6, left_usd: 0.4, month: "2026-12" }),
      () => new Response("Not Found", { status: 404 }),
    ];
    mockFetch(`${MODAL}/credit`, () => (answers.shift() ?? (() => new Response("gone", { status: 500 })))(), "GET");
    const first = await mcpOk("get_modal_credit", {});
    expect(first).toContain("## Modal credit this month");
    expect(first).toContain("- **pool1**: $23.40 used of $30.00, **$6.60 left** (credit size assumed) · read ");
    expect(first).toContain("Total left on readable accounts: $6.60 · credit starts over ");
    expect(await mcpOk("get_modal_credit", {})).toContain("**$0.40 left** (credit size assumed) · **out of credit**; takes no jobs");
    expect(await mcpOk("get_modal_credit", {})).toContain("- **pool1**: **usage unreadable**: The voice app on this account has no /credit yet");
  });

  it("skips an account that does not report its credit, and fails when no account can say", async () => {
    mockFetch(`${FOOTAGE}/credit`, () => new Response("Not Found", { status: 404 }), "GET");
    mockFetch(`${FOOTAGE}/jobs`, () => Response.json({ call_id: "never" }), "POST");
    const project = await seedProject({ name: "Silent credit project" });
    const res = await mcpCall("generate_stills", { project: str(project.id), look: "LOOK", shots: { moth: "A moth." }, seeds: [1] });
    expect(res.isError).toBe(true);
    expect(res.text).toBe(
      "No Modal account took the job. pool1: did not report its Modal credit (an old app, or its billing report failed), so it was skipped",
    );
  });

  it("refuses a stills job without a Modal account reachable for footage", async () => {
    mockFetch(`${FOOTAGE}/credit`, () => Response.json({ left_usd: 12 }), "GET");
    mockFetch(`${FOOTAGE}/jobs`, () => new Response("nope", { status: 500 }), "POST");
    const project = await seedProject({ name: "Dark project 2" });
    const res = await mcpCall("generate_stills", { project: str(project.id), look: "LOOK", shots: { moth: "A moth." }, seeds: [1] });
    expect(res.isError).toBe(true);
    expect(res.text).toBe("No Modal account took the job. pool1: answered 500");
  });
});

describe("ElevenLabs voices", () => {
  it("says it is not configured without a key, then looks up one voice with the default key", async () => {
    expect(await apiOk("GET", "/api/voices/abcdefghij1234567890", { cookie: member })).toEqual({ configured: false, voice: null });
    await apiOk("POST", "/api/keys", { cookie: admin, body: { provider: "elevenlabs", name: "Voices", value: "sk_test_voices_0123456789abcdef0123" } });
    mockFetch("https://api.elevenlabs.io/v1/voices/abcdefghij1234567890", () =>
      Response.json({
        voice_id: "abcdefghij1234567890",
        name: "Narrator",
        category: "premade",
        preview_url: "https://example.test/p.mp3",
        labels: { gender: "male", accent: "egyptian", language: "ar" },
      }),
    );
    expect(await apiOk("GET", "/api/voices/abcdefghij1234567890", { cookie: member })).toEqual({
      configured: true,
      voice: {
        id: "abcdefghij1234567890",
        name: "Narrator",
        description: "",
        gender: "male",
        age: "",
        accent: "egyptian",
        language: "ar",
        useCase: "",
        category: "premade",
        previewUrl: "https://example.test/p.mp3",
        source: "account",
      },
    });
    const bad = await api("GET", "/api/voices/not-an-id", { cookie: member });
    expect(bad.status).toBe(400);
    expect(bad.json).toEqual({ error: "That does not look like an ElevenLabs voice id." });
    expect(blockedRequests()).toEqual([]);
  });
});

describe("direct video uploads", () => {
  it("attaches an MP4 put straight into storage, and refuses and removes anything else", async () => {
    const project = await seedProject({ name: "Direct project" });
    const [id] = idsIn(await mcpOk("add_video", { project: str(project.id), title: "Big render", status: "draft" }), "vid");
    const complete = await link("complete", "videos", id, "/complete");

    const early = await api("POST", complete);
    expect(early.status).toBe(404);
    expect(early.json).toEqual({ error: "The file is not in storage yet. Run the upload command first, then this one." });

    await env.ASSETS_BUCKET.put(`videos/${id}-direct.mp4`, new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: "video/quicktime" } });
    const wrong = await api("POST", complete);
    expect(wrong.status).toBe(415);
    expect(wrong.json).toEqual({ error: "The upload was rejected (video/quicktime, 3 bytes): send an MP4 up to 2 GB with Content-Type: video/mp4." });
    expect(await env.ASSETS_BUCKET.head(`videos/${id}-direct.mp4`)).toBeNull();

    await env.ASSETS_BUCKET.put(`videos/${id}-direct.mp4`, new Uint8Array([1, 2, 3, 4]), { httpMetadata: { contentType: "video/mp4" } });
    expect(await apiOk("POST", complete)).toEqual({ ok: true, size: 4 });
    expect(obj((await apiOk("GET", `/api/videos/${id}`, { cookie: member })).video)).toMatchObject({ hasFile: true, size: 4, fileRemovedAt: null });
    const twice = await api("POST", complete);
    expect(twice.status).toBe(409);
  });
});
