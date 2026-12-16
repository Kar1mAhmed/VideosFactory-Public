// Channel health: green, amber or red with the reason (shared/domain/channel-health.ts).
import { describe, expect, it } from "vitest";
import { averageOverlap, evaluateHealth, incidentActive, paceLimits, type HealthFacts } from "./channel-health";

const calm: HealthFacts = {
  platform: "youtube",
  connection: "connected",
  monetization: "monetized",
  activeStrikes: 0,
  activeWarnings: 0,
  uploads24h: 1,
  uploads7d: 7,
  dailyLimit: null,
  overlap: 0.1,
  published: 10,
  warned: 0,
};

describe("evaluateHealth", () => {
  it("is green when everything is within limits", () => {
    expect(evaluateHealth(calm)).toEqual({ status: "green", reasons: ["No strikes, pace within limits, scripts varied."] });
  });

  it("turns red on an active strike, a suspension, a week over pace, template scripts or many WARN posts", () => {
    expect(evaluateHealth({ ...calm, activeStrikes: 1 }).status).toBe("red");
    expect(evaluateHealth({ ...calm, monetization: "suspended" }).status).toBe("red");
    expect(evaluateHealth({ ...calm, uploads7d: 15 }).reasons[0]).toBe("15 uploads in 7 days, over the week's limit of 14: slow down.");
    expect(evaluateHealth({ ...calm, overlap: 0.6 }).status).toBe("red");
    expect(evaluateHealth({ ...calm, published: 10, warned: 5 }).reasons).toEqual(["50% of posted videos went out with WARN verdicts."]);
  });

  it("turns amber on a warning, a busy day, rising overlap, some WARN posts or a broken connection", () => {
    expect(evaluateHealth({ ...calm, activeWarnings: 1 }).reasons).toEqual(["1 policy warning in the last 90 days."]);
    expect(evaluateHealth({ ...calm, uploads24h: 3 }).reasons).toEqual(["3 uploads in 24 hours, over the limit of 2 a day."]);
    expect(evaluateHealth({ ...calm, overlap: 0.45 }).status).toBe("amber");
    expect(evaluateHealth({ ...calm, published: 8, warned: 2 }).status).toBe("amber");
    expect(evaluateHealth({ ...calm, connection: "error" }).status).toBe("amber");
  });

  it("lists the red reasons before the amber ones", () => {
    const r = evaluateHealth({ ...calm, activeStrikes: 2, activeWarnings: 1 });
    expect(r).toEqual({ status: "red", reasons: ["2 active strikes: another one can close the channel.", "1 policy warning in the last 90 days."] });
  });

  it("ignores the WARN share below four posted videos", () => {
    expect(evaluateHealth({ ...calm, published: 3, warned: 3 }).status).toBe("green");
  });

  it("uses the channel's own daily limit when set", () => {
    expect(evaluateHealth({ ...calm, platform: "tiktok", uploads24h: 3, dailyLimit: 4 }).status).toBe("green");
    expect(evaluateHealth({ ...calm, platform: "youtube", uploads24h: 2, dailyLimit: 1 }).status).toBe("amber");
  });
});

describe("paceLimits", () => {
  it("defaults YouTube to 2 a day and 14 a week", () => {
    expect(paceLimits("youtube", null)).toEqual({ daily: 2, weekly: 14 });
    expect(paceLimits("youtube", 1)).toEqual({ daily: 1, weekly: 7 });
  });
});

describe("averageOverlap", () => {
  it("is null below two scripts", () => {
    expect(averageOverlap([])).toBeNull();
    expect(averageOverlap(["only one script here"])).toBeNull();
  });

  it("is 1 for identical scripts and 0 for unrelated ones", () => {
    expect(averageOverlap(["octopus hearts three blue", "octopus hearts three blue"])).toBe(1);
    expect(averageOverlap(["octopus hearts three blue", "volcano lava basalt magma"])).toBe(0);
  });

  it("averages each script's closest match", () => {
    // a and b share 2 of 4 words (0.5); c shares nothing: (0.5 + 0.5 + 0) / 3.
    const a = "octopus hearts three blue";
    const b = "octopus hearts volcano lava";
    const c = "galaxy stars comet orbit";
    expect(averageOverlap([a, b, c])).toBeCloseTo(1 / 3);
  });
});

describe("incidentActive", () => {
  it("counts an unresolved incident for 90 days", () => {
    expect(incidentActive({ happenedOn: "2026-10-01", resolvedAt: null }, "2026-12-12")).toBe(true);
    expect(incidentActive({ happenedOn: "2026-09-01", resolvedAt: null }, "2026-12-12")).toBe(false);
    expect(incidentActive({ happenedOn: "2026-12-01", resolvedAt: "2026-12-05T00:00:00Z" }, "2026-12-12")).toBe(false);
  });
});
