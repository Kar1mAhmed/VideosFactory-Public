// Modal usage: what an account's app says becomes a stored check, and how that check reads as a level and a line.
import { describe, expect, it } from "vitest";
import { parseModalUsage } from "../../integrations/modal";
import { type CreditCheck, type KeyFlagState, creditLevel, creditLine, creditView, tracksCredit, unitOf } from "./credits.rules";
import { modalReading, nextMonthStart } from "./usage.rules";
import { modalCreditsMarkdown } from "./credits.markdown";

const NOW = new Date("2026-12-14T09:00:00Z");
const noFlag: KeyFlagState = { flag: "", flag_note: "", flag_by_name: "", flag_left: null, flagged_at: null };
const answer = { credit_usd: 30, spent_usd: 13.06, left_usd: 16.94, month: "2026-12", credit_source: "assumed" };

/** The stored check of a Modal account that used `usd` dollars of a `credit` dollar month. */
const stored = (usd: number, credit = 30, extra: Partial<CreditCheck> = {}): CreditCheck => ({
  checked_at: "2026-12-14T08:00:00Z",
  ok: 1,
  plan: "",
  status: "assumed",
  used: Math.round(usd * 100),
  quota: credit * 100,
  resets_at: "2027-01-01T00:00:00.000Z",
  renews_at: null,
  error: "",
  ...extra,
});

describe("what an account's app reports", () => {
  it("reads the numbers of /credit", () => {
    expect(parseModalUsage(answer)).toEqual({ creditUsd: 30, spentUsd: 13.06, leftUsd: 16.94, month: "2026-12", source: "assumed" });
    expect(parseModalUsage({ ...answer, credit_source: "observed" })?.source).toBe("observed");
  });

  it("is null when a number is missing, as an app deployed before the usage fields answers", () => {
    expect(parseModalUsage({ detail: "boom" })).toBeNull();
    expect(parseModalUsage({ ...answer, spent_usd: "13" })).toBeNull();
    expect(parseModalUsage(null)).toBeNull();
  });
});

describe("the stored reading", () => {
  it("is whole cents, with the credit starting over on the 1st of next month", () => {
    const r = modalReading(parseModalUsage(answer) ?? { error: "unreadable" }, NOW);
    expect(r).toEqual({ plan: "", status: "assumed", used: 1306, quota: 3000, resetsAt: "2027-01-01T00:00:00.000Z", renewsAt: null });
  });

  it("keeps an overspent month: used above the credit", () => {
    const r = modalReading({ creditUsd: 30, spentUsd: 30.34, leftUsd: -0.34, month: "2026-12", source: "observed" }, NOW);
    expect(r).toMatchObject({ used: 3034, quota: 3000, status: "observed" });
  });

  it("passes an error through", () => {
    expect(modalReading({ error: "Modal refused the token." }, NOW)).toEqual({ error: "Modal refused the token." });
  });

  it("finds the next month start across a year end", () => {
    expect(nextMonthStart(new Date("2026-12-31T23:59:00Z"))).toBe("2027-01-01T00:00:00.000Z");
    expect(nextMonthStart(new Date("2026-02-10T00:00:00Z"))).toBe("2026-03-01T00:00:00.000Z");
  });
});

describe("a Modal account's level", () => {
  it("counts in dollars: ok, low under $5, out under $1", () => {
    expect(creditLevel(stored(13.06), noFlag, "usd")).toBe("ok");
    expect(creditLevel(stored(25.5), noFlag, "usd")).toBe("low");
    expect(creditLevel(stored(29.2), noFlag, "usd")).toBe("out");
    expect(creditLevel(stored(30.34), noFlag, "usd")).toBe("out");
  });

  it("is an error when the usage could not be read, and unknown before the first check", () => {
    expect(creditLevel(stored(0, 30, { ok: 0, used: null, quota: null, error: "Modal answered 503" }), noFlag, "usd")).toBe("error");
    expect(creditLevel(null, noFlag, "usd")).toBe("unknown");
  });
});

describe("a Modal account's view", () => {
  it("shows dollars, says the credit size is assumed, and projects the run-out day", () => {
    const v = creditView(stored(13.06), noFlag, NOW, "usd");
    expect(v).toMatchObject({ unit: "usd", assumed: true, used: 13.06, quota: 30, left: 16.94, level: "ok" });
    expect(v.summary).toBe("$16.94 of $30.00 credit left");
    // 13.4 days in (from 1 Dec), $13.06 used: about $0.97 a day; $16.94 left lasts to about 31 Dec, just before the reset.
    expect(v.runsOutAt?.slice(0, 10)).toBe("2026-12-31");
    expect(creditView(stored(5), noFlag, NOW, "usd").runsOutAt).toBeNull();
    expect(creditView(stored(25), noFlag, NOW, "usd").runsOutAt?.slice(0, 10)).toBe("2026-12-17");
  });

  it("is not assumed once Modal's own summary showed the credit size, nor without a reading", () => {
    expect(creditView(stored(30.34, 30, { status: "observed" }), noFlag, NOW, "usd").assumed).toBe(false);
    expect(creditView(null, noFlag, NOW, "usd").assumed).toBe(false);
    expect(creditView(stored(0, 30, { ok: 0, error: "x" }), noFlag, NOW, "usd").assumed).toBe(false);
  });

  it("reads one line for Claude, flagging a low account", () => {
    const line = creditLine(creditView(stored(26), noFlag, NOW, "usd"));
    expect(line).toContain("$4.00 of $30.00 credit left");
    expect(line).toContain("**low**");
  });
});

describe("which keys report credit", () => {
  it("ElevenLabs in credits, Modal in dollars, others not at all", () => {
    expect(tracksCredit({ provider: "elevenlabs" })).toBe(true);
    expect(tracksCredit({ provider: "modal" })).toBe(true);
    expect(tracksCredit({ provider: "gdrive" })).toBe(false);
    expect(unitOf("modal")).toBe("usd");
    expect(unitOf("elevenlabs")).toBe("credits");
  });
});

describe("the list for Claude", () => {
  it("lists used and left per account, marks the ones that take no jobs, and totals the readable ones", () => {
    const view = (c: CreditCheck | null) => creditView(c, noFlag, NOW, "usd");
    const md = modalCreditsMarkdown([
      { name: "account3", credit: view(stored(13.06)) },
      { name: "account7", credit: view(stored(29.4)) },
      { name: "account9", credit: view(stored(0, 30, { ok: 0, used: null, quota: null, error: "Modal answered 503" })) },
    ]);
    expect(md).toContain("**account3**: $13.06 used of $30.00, **$16.94 left**");
    expect(md).toContain("**out of credit**; takes no jobs");
    expect(md).toContain("**usage unreadable**: Modal answered 503; takes no jobs");
    expect(md).toContain("Total left on readable accounts: $17.54");
    expect(modalCreditsMarkdown([])).toContain("No Modal accounts");
  });
});
