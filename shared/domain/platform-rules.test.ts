import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, type RuleSetting, fillMessage, isRuleStale, paramsProblem, ruleBook } from "./platform-rules";
import { type VideoFacts, checkAll, checkPlatform, needsAiLabel } from "./platforms";

const clean: VideoFacts = {
  durationMs: 45_000,
  width: 1080,
  height: 1920,
  fps: 30,
  sizeBytes: 40 * 1024 * 1024,
  contentType: "video/mp4",
  hasFile: true,
  syntheticVoice: false,
  photorealistic: false,
  unlicensedSounds: false,
  recentOverlap: 0,
  videosToday: 0,
};

const active = (id: string, patch: Partial<RuleSetting> = {}): RuleSetting => {
  const d = DEFAULT_RULES.find((r) => r.id === id);
  if (!d) throw new Error(id);
  return { id, status: "active", level: d.level, params: d.params, message: d.message, sourceUrl: d.sourceUrl, ...patch };
};

const ids = (f: { rule: string }[]) => f.map((x) => x.rule);

describe("the default rules", () => {
  it("have unique ids, a source and a message each", () => {
    expect(new Set(DEFAULT_RULES.map((r) => r.id)).size).toBe(DEFAULT_RULES.length);
    for (const r of DEFAULT_RULES) {
      expect(r.sourceUrl).toMatch(/^https:\/\//);
      expect(r.message.length).toBeGreaterThan(10);
    }
  });
});

describe("ruleBook", () => {
  it("falls back to the code default when the table has no row", () => {
    const r = ruleBook([])("YT-T4");
    expect(r).toMatchObject({ on: true, level: "fail", params: { maxSeconds: 180 } });
  });

  it("takes level, numbers, message and source from the active row", () => {
    const r = ruleBook([active("YT-T4", { level: "warn", params: { maxSeconds: 60 }, message: "Too long", sourceUrl: "https://example.com/x" })])("YT-T4");
    expect(r).toMatchObject({ on: true, level: "warn", params: { maxSeconds: 60 }, message: "Too long", sourceUrl: "https://example.com/x" });
  });

  it("keeps a default number the row leaves out", () => {
    expect(ruleBook([active("FB-T5", { params: { maxSeconds: 60 } })])("FB-T5").params).toEqual({ minSeconds: 3, maxSeconds: 60 });
  });

  it("switches a rule off when its rows are retired and none is active", () => {
    expect(ruleBook([active("TT-M1", { status: "retired" })])("TT-M1").on).toBe(false);
    expect(ruleBook([active("TT-M1", { status: "retired" }), active("TT-M1")])("TT-M1").on).toBe(true);
  });

  it("ignores proposals and rejected rows", () => {
    const book = ruleBook([
      active("YT-T4", { status: "proposed", params: { maxSeconds: 1 } }),
      active("YT-T4", { status: "rejected", params: { maxSeconds: 2 } }),
    ]);
    expect(book("YT-T4")).toMatchObject({ on: true, params: { maxSeconds: 180 } });
  });
});

describe("the gate with the registry", () => {
  it("uses an approved number instead of the code's", () => {
    const facts = { ...clean, durationMs: 120_000 };
    expect(ids(checkPlatform("facebook", facts).findings)).toContain("FB-T5");
    expect(ids(checkPlatform("facebook", facts, ruleBook([active("FB-T5", { params: { minSeconds: 3, maxSeconds: 180 } })])).findings)).not.toContain("FB-T5");
  });

  it("turns a warning into a block when the level changes", () => {
    const facts = { ...clean, durationMs: 30_000 };
    expect(checkPlatform("tiktok", facts).verdict).toBe("warn");
    expect(checkPlatform("tiktok", facts, ruleBook([active("TT-M1", { level: "fail" })])).verdict).toBe("fail");
  });

  it("skips a rule that is switched off", () => {
    const facts = { ...clean, durationMs: 30_000 };
    expect(checkPlatform("tiktok", facts, ruleBook([active("TT-M1", { status: "retired" })])).verdict).toBe("pass");
  });

  it("fills the message from the params and the measured values, and links the source", () => {
    const f = checkPlatform("youtube", { ...clean, durationMs: 200_000 }).findings.find((x) => x.rule === "YT-T4");
    expect(f).toEqual({
      rule: "YT-T4",
      level: "fail",
      message: expect.stringContaining("At 200 s"),
      source: "https://support.google.com/youtube/answer/15424877",
    });
  });

  it("gives every finding a rule id, and a source unless it is the missing-file check", () => {
    const facts: VideoFacts = {
      ...clean,
      width: 1920,
      height: 1080,
      fps: 90,
      contentType: "video/webm",
      hasFile: false,
      syntheticVoice: true,
      unlicensedSounds: true,
    };
    for (const check of checkAll(facts))
      for (const f of check.findings) {
        expect(f.rule).toMatch(/^(YT|TT|IG|FB)-|^no-file$/);
        if (f.rule !== "no-file") expect(f.source).toMatch(/^https:\/\//);
      }
  });
});

describe("the AI label decision", () => {
  it("is on for a synthetic voice or a realistic style, off for motion graphics", () => {
    expect(needsAiLabel({ syntheticVoice: false, photorealistic: false })).toBe(false);
    expect(needsAiLabel({ syntheticVoice: true, photorealistic: false })).toBe(true);
    expect(needsAiLabel({ syntheticVoice: false, photorealistic: true })).toBe(true);
  });

  it("warns on every platform with that platform's field when the style is realistic", () => {
    const checks = checkAll({ ...clean, photorealistic: true });
    const ai = checks.map((c) => c.findings.find((f) => /AI label/.test(f.message)));
    expect(ai.map((f) => f?.rule)).toEqual(["YT-P1", "TT-P2", "IG-P3", "FB-P3"]);
    expect(ai[0]?.message).toContain("photorealistic scenes");
    expect(ai[0]?.message).toContain("status.containsSyntheticMedia");
    expect(ai[1]?.message).toContain("post_info.is_aigc");
    expect(ai[2]?.message).toContain("is_ai_generated");
  });

  it("says nothing about the label for motion graphics without a voice", () => {
    expect(checkAll(clean).flatMap((c) => ids(c.findings))).not.toContain("YT-P1");
  });
});

describe("fillMessage", () => {
  it("replaces known names and leaves unknown ones", () => {
    expect(fillMessage("{a} and {b}", { a: 1 })).toBe("1 and {b}");
  });
});

describe("paramsProblem", () => {
  it("accepts the rule's own numbers", () => {
    expect(paramsProblem("YT-T4", { maxSeconds: 90 })).toBeNull();
  });
  it("refuses a name the rule does not read", () => {
    expect(paramsProblem("YT-T4", { minSeconds: 3 })).toMatch(/no param "minSeconds"/);
  });
  it("refuses a value that is not a number", () => {
    expect(paramsProblem("YT-T4", { maxSeconds: "90" })).toMatch(/must be a number/);
    expect(paramsProblem("YT-T4", [1])).toMatch(/object of numbers/);
  });
});

describe("isRuleStale", () => {
  const now = new Date("2026-12-12T00:00:00Z");
  it("is stale after 45 days or when never verified", () => {
    expect(isRuleStale("2026-11-01T00:00:00Z", now)).toBe(false);
    expect(isRuleStale("2026-10-01T00:00:00Z", now)).toBe(true);
    expect(isRuleStale(null, now)).toBe(true);
  });
});
