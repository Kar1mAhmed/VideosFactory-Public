// Where a video is published, per platform (shared/domain/publishing.ts).
import { describe, expect, it } from "vitest";
import { platformState, publishSummary, type ChannelPost, type PlatformPublish } from "./publishing";
import { PLATFORM_LABELS } from "./platforms";

const ch = (state: ChannelPost["state"]): ChannelPost => ({
  accountId: "a",
  accountName: "A",
  state,
  publicationId: null,
  manualId: null,
  url: null,
  at: null,
  error: "",
  views: null,
  privacy: null,
  retryCount: 0,
});

describe("platformState", () => {
  it("is not posted with no channels", () => {
    expect(platformState([])).toBe("none");
  });
  it("shows live first, then uploading, scheduled, failed", () => {
    expect(platformState([ch("failed"), ch("posted")])).toBe("posted");
    expect(platformState([ch("scheduled"), ch("posting")])).toBe("posting");
    expect(platformState([ch("none"), ch("scheduled")])).toBe("scheduled");
    expect(platformState([ch("none"), ch("failed")])).toBe("failed");
  });
});

describe("publishSummary", () => {
  it("names the platforms in each state", () => {
    const p = (platform: PlatformPublish["platform"], state: ChannelPost["state"]): PlatformPublish => ({ platform, state, channels: [] });
    expect(publishSummary([p("youtube", "posted"), p("tiktok", "posted"), p("instagram", "scheduled"), p("facebook", "none")], PLATFORM_LABELS)).toBe(
      "on YouTube, TikTok; scheduled on Instagram; not on Facebook",
    );
  });
});
