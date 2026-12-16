// The rules of the detailed stats: what the cron reads per run and the retention curve's shape.
import { describe, expect, it } from "vitest";
import { PLATFORMS } from "../../../../shared/domain/platforms";
import {
  CHANNEL_AVAILABILITY,
  COMMENT_AVAILABILITY,
  VIDEO_AVAILABILITY,
  VIDEO_METRICS,
  commentsDue,
  oldestReadFirst,
  retentionDue,
  retentionPoints,
} from "./video-stats.rules";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-13T12:00:00Z");

describe("oldestReadFirst", () => {
  it("reads never-read items first, then the least recently read, up to the cap", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }];
    const last = new Map([
      ["a", "2026-12-13T06:00:00Z"],
      ["b", "2026-12-12T06:00:00Z"],
      ["d", "2026-12-13T00:00:00Z"],
    ]);
    expect(oldestReadFirst(items, last, 3).map((i) => i.id)).toEqual(["c", "b", "d"]);
  });
});

describe("retentionDue", () => {
  it("waits 3 days after posting, then reads once a week", () => {
    expect(retentionDue(null, null, NOW)).toBe(false);
    expect(retentionDue(new Date(NOW - 2 * DAY).toISOString(), null, NOW)).toBe(false);
    expect(retentionDue(new Date(NOW - 4 * DAY).toISOString(), null, NOW)).toBe(true);
    expect(retentionDue(new Date(NOW - 20 * DAY).toISOString(), "2026-12-10", NOW)).toBe(false);
    expect(retentionDue(new Date(NOW - 20 * DAY).toISOString(), "2026-12-06", NOW)).toBe(true);
  });
});

describe("commentsDue", () => {
  it("reads comments only when there are some and the count changed", () => {
    expect(commentsDue(null, undefined)).toBe(false);
    expect(commentsDue(0, undefined)).toBe(false);
    expect(commentsDue(3, undefined)).toBe(true);
    expect(commentsDue(3, 3)).toBe(false);
    expect(commentsDue(4, 3)).toBe(true);
  });
});

describe("retentionPoints", () => {
  it("cuts a curve to 10 points at 10% steps, taking the nearest reading", () => {
    const curve = Array.from({ length: 100 }, (_, i) => [(i + 1) / 100, 1 - i / 200] as [number, number]);
    const points = retentionPoints(curve);
    expect(points).toHaveLength(10);
    expect(points?.[0]).toEqual([0.1, 0.955]);
    expect(points?.[9]).toEqual([1, 0.505]);
  });

  it("is null when the platform has no curve", () => {
    expect(retentionPoints([])).toBeNull();
  });
});

describe("availability tables", () => {
  it("say for every platform and figure whether it is given, and why not", () => {
    for (const p of PLATFORMS) {
      for (const m of VIDEO_METRICS) expect(VIDEO_AVAILABILITY[p][m]).toBeDefined();
      expect(CHANNEL_AVAILABILITY[p].followers).toBeDefined();
      expect(COMMENT_AVAILABILITY[p]).toBeDefined();
    }
    expect(VIDEO_AVAILABILITY.youtube.saves.kind).toBe("never");
    expect(VIDEO_AVAILABILITY.tiktok.views.kind).toBe("permission");
    expect(COMMENT_AVAILABILITY.youtube.kind).toBe("given");
  });
});
