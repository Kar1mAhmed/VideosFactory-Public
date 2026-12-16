// Pure rules of project settings: normalising what is sent and naming what changed.
import { describe, expect, it } from "vitest";
import { normalizeBranding } from "../../../../shared/domain/branding";
import { changedBrandingLabels, changedSettingLabels, defaultSettings, normalizeSettings } from "./settings.rules";

describe("normalizeSettings", () => {
  it("fills every missing value with its default", () => {
    expect(normalizeSettings(undefined)).toEqual(defaultSettings());
    expect(normalizeSettings("nonsense")).toEqual(defaultSettings());
  });
  it("clamps numbers, trims and caps text, and keeps the base for wrong types", () => {
    const s = normalizeSettings({ videoLengthSec: 9000, postsPerDay: -3, voiceStability: 1.7, voiceSimilarity: 0.333, tone: "  calm  ", audience: 42 });
    expect(s.videoLengthSec).toBe(600);
    expect(s.postsPerDay).toBe(0);
    expect(s.voiceStability).toBe(1);
    expect(s.voiceSimilarity).toBe(0.33);
    expect(s.tone).toBe("calm");
    expect(s.audience).toBe("");
  });
  it("dedupes topics, caps them at 15, and refuses an unknown voice service", () => {
    const s = normalizeSettings({ pillars: ["a", "a", " b ", "", ...Array.from({ length: 20 }, (_, i) => `t${i}`)], voiceProvider: "other" });
    expect(s.pillars.slice(0, 2)).toEqual(["a", "b"]);
    expect(s.pillars).toHaveLength(15);
    expect(s.voiceProvider).toBe("modal");
  });
  it("keeps the Visuals setting: auto by default, only known values, the base when not sent", () => {
    expect(normalizeSettings({}).visuals).toBe("auto");
    expect(normalizeSettings({ visuals: "generated" }).visuals).toBe("generated");
    expect(normalizeSettings({ visuals: "nonsense" }).visuals).toBe("auto");
    expect(normalizeSettings({}, { ...normalizeSettings({}), visuals: "code" }).visuals).toBe("code");
  });
  it("keeps script approval off by default, takes only a boolean, and keeps the base when not sent", () => {
    expect(normalizeSettings({}).requireScriptApproval).toBe(false);
    expect(normalizeSettings({ requireScriptApproval: true }).requireScriptApproval).toBe(true);
    expect(normalizeSettings({ requireScriptApproval: "yes" }).requireScriptApproval).toBe(false);
    expect(normalizeSettings({}, { ...normalizeSettings({}), requireScriptApproval: true }).requireScriptApproval).toBe(true);
  });
  it("reads a patch over a base: only the sent keys change", () => {
    const base = normalizeSettings({ tone: "dry", videoLengthSec: 30 });
    expect(normalizeSettings({ audience: "kids" }, base)).toMatchObject({ tone: "dry", videoLengthSec: 30, audience: "kids" });
  });
});

describe("change labels", () => {
  it("names each changed setting once per label group, in key order", () => {
    const before = defaultSettings();
    expect(changedSettingLabels({ ...before, voiceId: "v", voiceName: "n", tone: "x" }, before)).toEqual(["voice", "voice", "tone"]);
    expect(changedSettingLabels(before, before)).toEqual([]);
  });
  it("names changed branding fields", () => {
    const before = normalizeBranding({});
    expect(changedBrandingLabels(normalizeBranding({ channelName: "Chan", bio: "b" }), before)).toEqual(["channel name", "bio"]);
  });
});
