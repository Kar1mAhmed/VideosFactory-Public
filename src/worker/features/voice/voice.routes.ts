// HTTP routes of voice. Voices: ElevenLabs voice discovery and the local voice models (generate a voiceover,
// poll the job, word timings). Public: the signed links the Modal job uploads to.
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { VoiceoverResponse } from "../../../../shared/contracts/media";
import type { LocalVoicesResponse, VoiceListResponse, VoiceResponse, WordsUploadResponse } from "../../../../shared/contracts/voice";
import { type AppEnv, actorOf } from "../../platform/env";
import { publicOrigin, readJson } from "../../platform/http";
import { text } from "../../platform/validate";
import { getVoiceoverRow, voiceoverView } from "../media";
import { checkLink } from "../settings";
import { serveWords, storeWords } from "./voice.files";
import { TTS_DEFAULTS, TTS_VOICES } from "./voice.rules";
import { currentVoiceover, failJob, generateVoiceover } from "./voice.service";
import { lookUpVoice, searchVoices, voiceKey } from "./voices.service";

export const publicRoutes = new Hono<AppEnv>();

// Word timings of a voiceover made on the voice models: the Modal job uploads them, sessions download them.
publicRoutes.put("/dl/voiceovers/:id/words", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "words", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return c.json({ ok: true, ...(await storeWords(c.env, id, c.req.raw)) } satisfies WordsUploadResponse);
});
publicRoutes.get("/dl/voiceovers/:id/words", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "get-words", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  return serveWords(c.env, await getVoiceoverRow(c.env, id), true);
});
// A voice job that could not finish says why.
publicRoutes.post("/dl/voiceovers/:id/fail", async (c) => {
  const id = c.req.param("id");
  await checkLink(c.env, { purpose: "fail", id: id, exp: c.req.query("exp"), sig: c.req.query("sig") });
  const b = await readJson(c);
  await failJob(c.env, id, text(b.error, 1000) || "The voice job failed without a reason.");
  return c.json({ ok: true } satisfies OkResponse);
});

export const routes = new Hono<AppEnv>();

// ?key=<id> picks the ElevenLabs key, ?project=<id> uses that project's choice, otherwise the default key.
const keyOf = (c: { env: AppEnv["Bindings"]; req: { query: (k: string) => string | undefined } }) =>
  voiceKey(c.env, { projectId: c.req.query("project") || undefined, keyId: c.req.query("key") || undefined });

routes.get("/voices", async (c) => {
  const key = await keyOf(c);
  if (!key) return c.json({ configured: false, keyName: null, voices: [], hasMore: false, nextPage: null } satisfies VoiceListResponse);
  const found = await searchVoices(key, {
    source: c.req.query("source") === "library" ? "library" : "account",
    search: text(c.req.query("search"), 80),
    language: text(c.req.query("language"), 10),
    gender: text(c.req.query("gender"), 20),
    page: c.req.query("page") ?? "",
  });
  return c.json({ configured: true, keyName: key.name, ...found } satisfies VoiceListResponse);
});

routes.get("/voices/:id", async (c) => {
  const key = await keyOf(c);
  if (!key) return c.json({ configured: false, voice: null } satisfies VoiceResponse);
  return c.json({ configured: true, voice: await lookUpVoice(key, c.req.param("id")) } satisfies VoiceResponse);
});

// Local voice models (English, German): the voices, and starting a job.
routes.get("/voiceovers/voices", (c) => c.json({ voices: TTS_VOICES, defaults: TTS_DEFAULTS } satisfies LocalVoicesResponse));
routes.post("/voiceovers/generate", async (c) => {
  const row = await generateVoiceover(c.env, { input: await readJson(c), origin: publicOrigin(c.req.raw) }, actorOf(c.get("user")));
  return c.json({ voiceover: voiceoverView(row) } satisfies VoiceoverResponse);
});
routes.get("/voiceovers/:id", async (c) => c.json({ voiceover: voiceoverView(await currentVoiceover(c.env, c.req.param("id"))) } satisfies VoiceoverResponse));
routes.get("/voiceovers/:id/words", async (c) => serveWords(c.env, await getVoiceoverRow(c.env, c.req.param("id")), c.req.query("download") === "1"));
