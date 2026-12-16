// Pure logic of voice jobs: languages, the voice service of a project, defaults, Modal keys, segments.
import { describe, expect, it } from "vitest";
import { voiceProviderOf } from "../../../../shared/domain/voice";
import { parseModalKey } from "../../integrations/modal";
import { normalizeSettings } from "../projects";
import { TTS_DEFAULTS, TTS_VOICES, chooseLocalVoice, cleanSegments, jobVerdict, ttsLanguage } from "./voice.rules";

describe("voice jobs", () => {
  it("knows which languages the local models speak", () => {
    expect(ttsLanguage("en")).toBe("en");
    expect(ttsLanguage("de-DE")).toBe("de");
    expect(ttsLanguage("ar-EG")).toBeNull();
  });
  it("picks the voice service from the project's setting", () => {
    expect(voiceProviderOf("en", {})).toBe("modal");
    expect(voiceProviderOf("en", { voiceProvider: "elevenlabs" })).toBe("elevenlabs");
    expect(voiceProviderOf("de-DE", { voiceProvider: "modal" })).toBe("modal");
    expect(voiceProviderOf("ar-EG", { voiceProvider: "modal" })).toBe("elevenlabs");
    expect(normalizeSettings({ voiceProvider: "elevenlabs" }).voiceProvider).toBe("elevenlabs");
    expect(normalizeSettings({ voiceProvider: "other" }).voiceProvider).toBe("modal");
    expect(normalizeSettings({}, { ...normalizeSettings({}), voiceProvider: "elevenlabs" }).voiceProvider).toBe("elevenlabs");
  });
  it("has a default voice per language that exists", () => {
    for (const [lang, id] of Object.entries(TTS_DEFAULTS)) expect(TTS_VOICES.find((v) => v.id === id)?.language).toBe(lang);
  });
  it("parses a Modal key", () => {
    const a = parseModalKey("acc", "https://ws--vf-tts-web.us-east.modal.run/#wk-1.ws-2");
    expect(a).toEqual({ name: "acc", url: "https://ws--vf-tts-web.us-east.modal.run", keyId: "wk-1", secret: "ws-2" });
    expect(() => parseModalKey("acc", "https://x.modal.run")).toThrow();
  });
  it("splits plain text into segments and checks limits", () => {
    expect(cleanSegments({ text: "One.\n\n Two. \n" })).toEqual([
      { text: "One.", pause: 0.25 },
      { text: "Two.", pause: 0.25 },
    ]);
    expect(cleanSegments({ segments: [{ text: "Hi", style: "calm", pause: 9 }, "Bye"] })).toEqual([{ text: "Hi", style: "calm", pause: 3 }, { text: "Bye" }]);
    expect(() => cleanSegments({ text: "   " })).toThrow();
    expect(() =>
      cleanSegments({ text: "x".repeat(1200) + "\n" + "y".repeat(1200) + "\n" + "z".repeat(1200) + "\n" + "w".repeat(1200) + "\n" + "v".repeat(1200) }),
    ).toThrow();
  });
  it("picks the asked voice, else the project's, else the language default, and refuses the rest", () => {
    const en = { name: "Hearts", language: "en-US" };
    expect(chooseLocalVoice(en, {}, { language: "", voice: "" })).toMatchObject({ language: "en", voice: { id: TTS_DEFAULTS.en } });
    expect(chooseLocalVoice(en, { localVoice: "en-d" }, { language: "", voice: "" }).voice.id).toBe("en-d");
    expect(() => chooseLocalVoice({ name: "Arabic", language: "ar-EG" }, {}, { language: "", voice: "" })).toThrow(
      /speak English and German. "Arabic" is ar-EG/,
    );
    expect(() => chooseLocalVoice(en, { voiceProvider: "elevenlabs" }, { language: "", voice: "" })).toThrow(/set to make its voiceovers with ElevenLabs/);
    expect(() => chooseLocalVoice(en, {}, { language: "", voice: "zz" })).toThrow(/^No local voice "zz"/);
    expect(() => chooseLocalVoice(en, {}, { language: "", voice: TTS_DEFAULTS.de })).toThrow(/speaks German, but this voiceover is English/);
  });
  it("reads what Modal says about a quiet job", () => {
    expect(jobVerdict("pool1", { httpStatus: 200, status: "failed" })).toBe("The job failed on pool1: no reason given");
    expect(jobVerdict("pool1", { httpStatus: 200, status: "done" })).toBe("The job finished on pool1, but its files never arrived here.");
    expect(jobVerdict("pool1", { httpStatus: 404 })).toBe("pool1 no longer knows this job.");
    expect(jobVerdict("pool1", { httpStatus: 200, status: "running" })).toBe("");
  });
});
