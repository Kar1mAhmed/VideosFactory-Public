import { describe, expect, it } from "vitest";
import { type RuleFields, readProposal, readRuleEdit, ruleIdProblem, sourceUrlProblem } from "./platform-rules.rules";

const base: RuleFields = {
  platform: "youtube",
  kind: "technical",
  level: "fail",
  title: "Short length",
  params: { maxSeconds: 180 },
  message: "Too long",
  sourceUrl: "https://support.google.com/youtube/answer/15424877",
  sourceQuote: "",
};

const evidence = {
  source_url: "https://support.google.com/youtube/answer/15424877",
  source_quote: "Shorts can be up to 3 minutes",
  reason: "YouTube changed it",
};

describe("readRuleEdit", () => {
  it("keeps only the fields sent", () => {
    expect(readRuleEdit("YT-T4", { level: "warn", params: { maxSeconds: 90 } })).toEqual({ ok: { level: "warn", params: { maxSeconds: 90 } } });
  });
  it("refuses an empty edit", () => {
    expect(readRuleEdit("YT-T4", {})).toEqual({ problem: expect.stringMatching(/Nothing to change/) });
  });
  it("refuses an unknown level, a param the rule does not read, and a source that is not https", () => {
    expect(readRuleEdit("YT-T4", { level: "block" })).toEqual({ problem: expect.stringMatching(/level must be/) });
    expect(readRuleEdit("YT-T4", { params: { maxMinutes: 3 } })).toEqual({ problem: expect.stringMatching(/no param/) });
    expect(readRuleEdit("YT-T4", { sourceUrl: "http://example.com" })).toEqual({ problem: "source_url must be an https address." });
  });
  it("lets a rule be switched on or off, nothing else", () => {
    expect(readRuleEdit("YT-T4", { status: "retired" })).toEqual({ ok: { status: "retired" } });
    expect(readRuleEdit("YT-T4", { status: "proposed" })).toEqual({ problem: expect.stringMatching(/status must be/) });
  });
});

describe("readProposal", () => {
  it("copies what a change to an existing rule leaves out", () => {
    const read = readProposal({ rule_id: "yt-t4", params: { maxSeconds: 240 }, ...evidence }, base);
    expect(read).toEqual({
      ok: {
        id: "YT-T4",
        platform: "youtube",
        kind: "technical",
        level: "fail",
        title: "Short length",
        params: { maxSeconds: 240 },
        message: "Too long",
        sourceUrl: evidence.source_url,
        sourceQuote: evidence.source_quote,
        reason: "YouTube changed it",
        retire: false,
      },
    });
  });

  it("needs the source, the quote and the reason", () => {
    expect(readProposal({ rule_id: "YT-T4", source_quote: "x", reason: "y" }, base)).toEqual({ problem: expect.stringMatching(/source_url/) });
    expect(readProposal({ rule_id: "YT-T4", source_url: evidence.source_url, reason: "y" }, base)).toEqual({ problem: expect.stringMatching(/source_quote/) });
    expect(readProposal({ rule_id: "YT-T4", source_url: evidence.source_url, source_quote: "x" }, base)).toEqual({ problem: expect.stringMatching(/reason/) });
  });

  it("needs platform, kind, level and message for a new rule", () => {
    expect(readProposal({ rule_id: "YT-M9", ...evidence }, null)).toEqual({ problem: expect.stringMatching(/platform must be/) });
    const ok = readProposal({ rule_id: "YT-M9", platform: "youtube", kind: "monetization", level: "warn", message: "New limit", ...evidence }, null);
    expect("ok" in ok && ok.ok.id).toBe("YT-M9");
  });

  it("refuses to retire a rule that does not exist", () => {
    expect(readProposal({ rule_id: "YT-M9", retire: true, ...evidence }, null)).toEqual({ problem: expect.stringMatching(/nothing to retire/) });
  });

  it("refuses params the rule does not read", () => {
    expect(readProposal({ rule_id: "YT-T4", params: { seconds: 3 }, ...evidence }, base)).toEqual({ problem: expect.stringMatching(/no param/) });
  });
});

describe("ids and sources", () => {
  it("accepts YT-M2 and refuses free text", () => {
    expect(ruleIdProblem("YT-M2")).toBeNull();
    expect(ruleIdProblem("IG-T6MIN")).toBeNull();
    expect(ruleIdProblem("the youtube rule")).not.toBeNull();
  });
  it("wants an https page", () => {
    expect(sourceUrlProblem("https://support.google.com/youtube/answer/1")).toBeNull();
    expect(sourceUrlProblem("not a url")).toBe("source_url is not a web address.");
    expect(sourceUrlProblem("")).toMatch(/Give the source_url/);
  });
});
