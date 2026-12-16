// The team's time: schedule values are Cairo wall time, whatever zone the browser runs in.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fromTeamInput, teamInputValue, teamTime } from "./format";

const iso = (value: string) => fromTeamInput(value).toISOString();

// Run every case in browser zones other than Cairo: Node reads TZ again when it changes.
for (const zone of ["UTC", "America/New_York", "Asia/Tokyo"]) {
  describe(`Cairo time in a browser set to ${zone}`, () => {
    const before = process.env.TZ;
    beforeEach(() => {
      process.env.TZ = zone;
    });
    afterEach(() => {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    });

    it("reads a winter value as UTC+2 and a summer value as UTC+3", () => {
      expect(iso("2026-12-10T14:30")).toBe("2026-12-10T12:30:00.000Z");
      expect(iso("2026-07-15T12:00")).toBe("2026-07-15T09:00:00.000Z");
    });

    it("gets the right instant on both sides of the spring change (24 Apr 2026, 00:00 → 01:00)", () => {
      expect(iso("2026-04-23T23:30")).toBe("2026-04-23T21:30:00.000Z");
      expect(iso("2026-04-24T01:30")).toBe("2026-04-23T22:30:00.000Z");
    });

    it("gets the right instant before and after the autumn change (29 Oct 2026, 24:00 → 23:00)", () => {
      expect(iso("2026-10-29T22:00")).toBe("2026-10-29T19:00:00.000Z");
      expect(iso("2026-10-30T01:00")).toBe("2026-10-29T23:00:00.000Z");
    });

    it("gives the input value in Cairo time, and reads it back to the same minute", () => {
      const at = new Date("2026-12-10T12:30:00Z");
      expect(teamInputValue(at)).toBe("2026-12-10T14:30");
      expect(fromTeamInput(teamInputValue(at)).toISOString()).toBe(at.toISOString());
      expect(teamInputValue(new Date("2026-07-15T21:15:00Z"))).toBe("2026-07-16T00:15");
    });

    it("writes a time as Cairo time, with or without the year", () => {
      expect(teamTime("2026-12-11T15:30:00Z")).toBe("11 Dec 2026, 17:30 Cairo time");
      expect(teamTime("2026-12-11T15:30:00Z", false)).toBe("11 Dec, 17:30 Cairo time");
      expect(teamTime("2026-07-01T21:05:00Z", false)).toBe("2 Jul, 00:05 Cairo time");
    });
  });
}

it("gives an invalid date for an empty or broken value", () => {
  expect(Number.isNaN(fromTeamInput("").getTime())).toBe(true);
  expect(Number.isNaN(fromTeamInput("2026-12-10").getTime())).toBe(true);
});
