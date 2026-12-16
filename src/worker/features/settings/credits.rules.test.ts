// Pure rules of key credits: the level a key is at, the run-out day, when a flag clears itself,
// and which key to use instead.
import { describe, expect, it } from "vitest";
import { type CreditCheck, type KeyFlagState, covers, creditLevel, creditLine, creditView, flagClears, runsOutAt, suggestKey } from "./credits.rules";

const NOW = new Date("2026-12-12T12:00:00Z");
const noFlag: KeyFlagState = { flag: "", flag_note: "", flag_by_name: "", flag_left: null, flagged_at: null };
const check = (used: number, quota: number, extra: Partial<CreditCheck> = {}): CreditCheck => ({
  checked_at: "2026-12-12T11:00:00Z",
  ok: 1,
  plan: "starter",
  used,
  quota,
  resets_at: "2027-01-02T00:00:00Z",
  renews_at: "2027-01-02T01:00:00Z",
  error: "",
  ...extra,
});

describe("credit level", () => {
  it("goes from ok to low to out as credits run down", () => {
    expect(creditLevel(check(10_000, 40_000), noFlag)).toBe("ok");
    expect(creditLevel(check(38_000, 40_000), noFlag)).toBe("low");
    expect(creditLevel(check(39_886, 40_000), noFlag)).toBe("out");
  });

  it("says unknown before the first check, error when the check failed, flagged above all", () => {
    expect(creditLevel(null, noFlag)).toBe("unknown");
    expect(creditLevel(check(0, 0, { ok: 0, error: "ElevenLabs refused the key." }), noFlag)).toBe("error");
    expect(creditLevel(check(0, 40_000), { ...noFlag, flag: "blocked" })).toBe("flagged");
  });
});

describe("run-out day", () => {
  it("projects this period's pace to the reset, and says nothing when the credits last", () => {
    // Period started 2 Dec: 10.5 days in, 20,000 used, 20,000 left: 10.5 more days.
    expect(runsOutAt(check(20_000, 40_000), NOW)?.slice(0, 10)).toBe("2026-12-23");
    expect(runsOutAt(check(2_000, 40_000), NOW)).toBeNull();
    expect(runsOutAt(check(0, 40_000), NOW)).toBeNull();
  });
});

describe("view and line", () => {
  it("writes what is left, the plan, the reset and the renewal, and marks a stale check", () => {
    const v = creditView(check(39_886, 40_000), noFlag, NOW);
    expect(v).toMatchObject({ level: "out", left: 114, quota: 40_000, stale: false, summary: "114 of 40,000 credits left" });
    expect(creditLine(v)).toBe("114 of 40,000 credits left · starter plan · resets 2 Jan · renews 2 Jan · **out of credits**");
    expect(creditView(check(0, 100, { checked_at: "2026-12-11T00:00:00Z" }), noFlag, NOW).stale).toBe(true);
  });

  it("names a reported problem and who reported it", () => {
    const v = creditView(check(100, 10_000), { ...noFlag, flag: "blocked", flag_note: "detected_unusual_activity", flag_by_name: "Claude" }, NOW);
    expect(v.flag).toMatchObject({ problem: "blocked", byName: "Claude" });
    expect(creditLine(v)).toContain("**Blocked by ElevenLabs** (reported by Claude: detected_unusual_activity)");
  });
});

describe("flags clear by themselves only when the numbers show it", () => {
  it("clears out of credits once the credits came back", () => {
    const f: KeyFlagState = { ...noFlag, flag: "out_of_credits", flag_left: 114 };
    expect(flagClears(f, check(39_500, 40_000))).toBe(false);
    expect(flagClears(f, check(0, 40_000))).toBe(true);
  });

  it("clears refused when the key reads its account again; keeps blocked and other", () => {
    expect(flagClears({ ...noFlag, flag: "refused" }, check(0, 10_000))).toBe(true);
    expect(flagClears({ ...noFlag, flag: "refused" }, check(0, 0, { ok: 0 }))).toBe(false);
    expect(flagClears({ ...noFlag, flag: "blocked" }, check(0, 10_000))).toBe(false);
    expect(flagClears({ ...noFlag, flag: "other" }, check(0, 10_000))).toBe(false);
  });
});

describe("another key", () => {
  const key = (id: string, used: number, quota: number, flag = "") => ({ id, credit: creditView(check(used, quota), { ...noFlag, flag }, NOW) });

  it("picks the key with the most credits that covers the job, never a flagged one", () => {
    const keys = [key("mine", 39_886, 40_000), key("small", 8_411, 10_000), key("big", 7_251, 40_000), key("flagged", 0, 100_000, "blocked")];
    expect(covers(keys[0].credit, 2000)).toBe(false);
    expect(suggestKey(keys, 2000, "mine")?.id).toBe("big");
    expect(suggestKey(keys, 50_000, "mine")).toBeNull();
  });
});
