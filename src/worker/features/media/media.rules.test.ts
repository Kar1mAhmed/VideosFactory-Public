// Pure rules of voiceovers and videos: uploads, direct uploads, reading fields, captions before review.
import { describe, expect, it } from "vitest";
import {
  captionsOf,
  checkCaptionsForReview,
  checkUploadHeaders,
  directUploadProblem,
  directVideoKey,
  longText,
  num,
  removedFileMessage,
  replaceRefusal,
  replacementVideoKey,
  slugListOf,
  statusFilter,
  statusOf,
} from "./media.rules";

describe("replacementVideoKey", () => {
  it("never lands on the current file", () => {
    expect(replacementVideoKey("vid_1", null)).toBe(directVideoKey("vid_1"));
    expect(replacementVideoKey("vid_1", "videos/vid_1-abcd1234.mp4")).toBe(directVideoKey("vid_1"));
    expect(replacementVideoKey("vid_1", directVideoKey("vid_1"))).toBe("videos/vid_1-direct-b.mp4");
    expect(replacementVideoKey("vid_1", "videos/vid_1-direct-b.mp4")).toBe(directVideoKey("vid_1"));
  });
});

describe("replaceRefusal", () => {
  it("allows a video that is not posted, queued posts included", () => {
    expect(replaceRefusal({ status: "review", livePosts: 0, postingNow: 0 })).toBeNull();
    expect(replaceRefusal({ status: "approved", livePosts: 0, postingNow: 0 })).toBeNull();
  });
  it("refuses a published or posted video, and one uploading now", () => {
    expect(replaceRefusal({ status: "published", livePosts: 0, postingNow: 0 })).toContain("already posted");
    expect(replaceRefusal({ status: "approved", livePosts: 1, postingNow: 0 })).toContain("already posted");
    expect(replaceRefusal({ status: "approved", livePosts: 0, postingNow: 1 })).toContain("uploading");
  });
  it("allows a posted video whose file was removed, unless it is uploading now", () => {
    expect(replaceRefusal({ status: "published", livePosts: 2, postingNow: 0, fileRemoved: true })).toBeNull();
    expect(replaceRefusal({ status: "published", livePosts: 2, postingNow: 1, fileRemoved: true })).toContain("uploading");
  });
});

describe("removedFileMessage", () => {
  it("says the file is gone after publishing, or to save space", () => {
    expect(removedFileMessage({ file_removed_at: "2026-12-14T01:00:00Z", file_removed_reason: "auto-cleanup" })).toContain(
      "after the video was posted on every platform",
    );
    expect(removedFileMessage({ file_removed_at: "2026-12-14T01:00:00Z", file_removed_reason: null })).toContain("to save space");
  });
});

describe("checkUploadHeaders", () => {
  it("takes the folder's types and refuses others with the list", () => {
    expect(checkUploadHeaders("voiceovers", "audio/mpeg; x=1", "10")).toEqual({ type: "audio/mpeg", ext: "mp3", declared: 10 });
    expect(() => checkUploadHeaders("posters", "image/gif", null)).toThrow("Send the file with a Content-Type header. Accepted here: jpg, png, webp.");
    expect(() => checkUploadHeaders("videos", null, null)).toThrow("Accepted here: mp4, mov, webm.");
  });
  it("refuses a declared size over the folder's limit", () => {
    expect(() => checkUploadHeaders("previews", "video/mp4", String(12 * 1024 * 1024 + 1))).toThrow("That file is over 12 MB.");
    expect(checkUploadHeaders("videos", "video/mp4", "not a number").declared).toBeNaN();
  });
});

describe("directUploadProblem", () => {
  it("passes an MP4 of 1 byte to 2 GB", () => {
    expect(directUploadProblem("video/mp4", 1)).toBeNull();
    expect(directUploadProblem("video/mp4", 0)).toContain("(video/mp4, 0 bytes)");
    expect(directUploadProblem(undefined, 5)).toContain("(no content type, 5 bytes)");
    expect(directUploadProblem("video/mp4", 2 * 1024 * 1024 * 1024 + 1)).not.toBeNull();
  });
});

describe("reading fields", () => {
  it("reads numbers, texts, statuses and slug lists", () => {
    expect(num("30", 1, 240)).toBe(30);
    expect(num(500, 1, 240)).toBeNull();
    expect(longText("  script  ")).toBe("script");
    expect(longText(5)).toBe("");
    expect(statusOf("approved", "review")).toBe("approved");
    expect(statusOf("posted", "review")).toBe("review");
    expect(statusFilter("draft")).toBe("draft");
    expect(statusFilter("")).toBeUndefined();
    expect(slugListOf([" a ", "a", "", "b"])).toBe('["a","b"]');
    expect(slugListOf("a")).toBe("[]");
  });
});

describe("captions", () => {
  it("refuses a caption over a platform's limit", () => {
    expect(() => captionsOf({ youtube: { title: "x".repeat(200), text: "", hashtags: [] } })).toThrow(/^Fix the captions: YouTube: /);
  });
  it("needs a caption for each platform the project posts to, or all four without accounts", () => {
    expect(() => checkCaptionsForReview([], {})).toThrow(/Missing: YouTube, TikTok, Instagram, Facebook\./);
    expect(() => checkCaptionsForReview(["tiktok"], { youtube: { title: "Hi", text: "Hi", hashtags: [] } })).toThrow(/Missing: TikTok\./);
    expect(() => checkCaptionsForReview(["tiktok"], { tiktok: { text: "Hi", hashtags: ["x"] } })).not.toThrow();
  });
});
