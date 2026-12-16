// How performance is written for Claude: the opening line, medians, engagement and one line
// per video.
import { describe, expect, it } from "vitest";
import { engagementOf, fmt, hookOf, median, perfLine } from "./analytics.markdown";
import type { PerformanceRow } from "./analytics.service";

const row = (over: Partial<PerformanceRow> = {}): PerformanceRow => ({
  video_id: "vid_1",
  title: "Octopus hearts",
  script: "Octopuses have three hearts. Two pump blood to the gills.",
  duration_ms: 31_400,
  source_id: "src_1",
  platform: "youtube",
  account_name: "Octo Tube",
  posted_at: "2026-11-01T10:00:00.000Z",
  url: "https://www.youtube.com/shorts/abc",
  views: 1200,
  likes: 60,
  comments: 12,
  shares: 8,
  avg_view_duration: 21.25,
  avg_view_percentage: 68.04,
  ...over,
});

describe("hookOf", () => {
  it("takes the first sentence, in English or Arabic", () => {
    expect(hookOf("  Octopuses have three hearts.\nTwo pump blood. ")).toBe("Octopuses have three hearts.");
    expect(hookOf("ليه الأخطبوط عنده ٣ قلوب؟ تعالى نشوف.")).toBe("ليه الأخطبوط عنده ٣ قلوب؟");
    expect(hookOf("")).toBe("");
  });

  it("cuts a long opening at 160 characters", () => {
    const hook = hookOf("a".repeat(200));
    expect(hook).toHaveLength(158);
    expect(hook.endsWith("…")).toBe(true);
  });
});

describe("median", () => {
  it("is the middle value, or the mean of the two middle ones", () => {
    expect(median([])).toBeNull();
    expect(median([5, 1, 3])).toBe(3);
    expect(median([4, 1, 3, 2])).toBe(2.5);
  });
});

describe("engagementOf and fmt", () => {
  it("counts likes, comments and shares per 100 views", () => {
    expect(engagementOf(row())).toBe(6.666666666666667);
    expect(engagementOf(row({ views: 0 }))).toBeNull();
    expect(engagementOf(row({ likes: null, comments: null, shares: null }))).toBe(0);
  });

  it("writes numbers with separators and a dash for none", () => {
    expect(fmt(1234567)).toBe("1,234,567");
    expect(fmt(68.04, 1)).toBe("68");
    expect(fmt(6.666, 2)).toBe("6.67");
    expect(fmt(null)).toBe("–");
  });
});

describe("perfLine", () => {
  it("lists what is known about one posted video", () => {
    expect(perfLine(row())).toBe(
      '- **Octopus hearts** (youtube · Octo Tube): 1,200 views, 68% watched, 21.3 s average view, 6.67% engagement, 31 s long, posted 2026-11-01. video `vid_1`, source `src_1`.\n  Opening: "Octopuses have three hearts."',
    );
  });

  it("leaves out what is not known", () => {
    expect(
      perfLine(
        row({
          account_name: null,
          avg_view_percentage: null,
          avg_view_duration: null,
          duration_ms: null,
          posted_at: null,
          source_id: null,
          script: "",
          views: 0,
        }),
      ),
    ).toBe("- **Octopus hearts** (youtube): 0 views. video `vid_1`.");
  });
});
