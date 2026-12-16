// Links of posts recorded by hand.
import { describe, expect, it } from "vitest";
import { manualPostLink } from "./publish-state.service";

describe("manualPostLink", () => {
  it("accepts no link, or a link on the platform", () => {
    expect(manualPostLink("youtube", undefined)).toBe("");
    expect(manualPostLink("youtube", "   ")).toBe("");
    expect(manualPostLink("youtube", " https://youtu.be/abc ")).toBe("https://youtu.be/abc");
    expect(manualPostLink("youtube", "https://www.youtube.com/shorts/abc")).toBe("https://www.youtube.com/shorts/abc");
    expect(manualPostLink("facebook", "http://fb.watch/xyz")).toBe("http://fb.watch/xyz");
    expect(manualPostLink("instagram", "https://www.instagram.com/reel/abc/")).toBe("https://www.instagram.com/reel/abc/");
  });

  it("refuses a link that is not a web address", () => {
    expect(() => manualPostLink("tiktok", "tiktok.com/@octo/video/1")).toThrow("The link must be a full web address, starting with https://.");
    expect(() => manualPostLink("tiktok", "ftp://tiktok.com/video")).toThrow("The link must be a full web address, starting with https://.");
  });

  it("refuses a link on another platform, or a look-alike host", () => {
    expect(() => manualPostLink("tiktok", "https://www.youtube.com/shorts/abc")).toThrow(
      "That link is not on tiktok. Paste the post's link from the platform.",
    );
    expect(() => manualPostLink("youtube", "https://notyoutube.com/watch")).toThrow("That link is not on youtube.");
  });
});
