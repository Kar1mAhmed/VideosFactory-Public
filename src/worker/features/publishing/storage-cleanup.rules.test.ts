// Which published videos lose their file in R2: only one posted on every platform it is meant for,
// confirmed, past the wait period, with objects nothing else uses.
import { describe, expect, it } from "vitest";
import type { Platform } from "../../../../shared/domain/platforms";
import {
  type CleanupFacts,
  type CleanupManualPost,
  type CleanupPublication,
  type CleanupVerdict,
  judgeVideo,
  keysToDelete,
  objectKeysOf,
} from "./storage-cleanup.rules";

const NOW = new Date("2026-12-14T12:00:00.000Z");
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

let n = 0;
const pub = (platform: Platform, over: Partial<CleanupPublication> = {}): CleanupPublication => ({
  accountId: `acc_${platform}_${++n}`,
  platform,
  status: "posted",
  privacy: "public",
  platformPostId: `post_${n}`,
  platformUrl: `https://${platform}.example/${n}`,
  postedAt: daysAgo(8),
  missingSince: null,
  createdAt: daysAgo(9),
  ...over,
});

const facts = (over: Partial<CleanupFacts> = {}): CleanupFacts => ({
  video: {
    id: "vid_1",
    title: "A video",
    status: "published",
    archived: false,
    fileKey: "videos/vid_1-abc.mp4",
    posterKey: "posters/vid_1-abc.jpg",
    previewKey: "previews/vid_1-abc.mp4",
    size: 1000,
  },
  publications: [pub("youtube"), pub("tiktok")],
  manualPosts: [],
  projectPlatforms: ["youtube", "tiktok"],
  sharedKeys: new Set(),
  now: NOW,
  waitDays: 7,
  ...over,
});

const keptFor = (v: CleanupVerdict) => (v.action === "keep" ? v.reason : "deleted");

describe("judgeVideo", () => {
  it("selects a video posted everywhere 8 days ago, with its file, poster and preview", () => {
    const v = judgeVideo(facts());
    expect(v.action).toBe("delete");
    if (v.action !== "delete") return;
    expect(keysToDelete(v.objects)).toEqual(["videos/vid_1-abc.mp4", "posters/vid_1-abc.jpg", "previews/vid_1-abc.mp4"]);
    expect(v.platforms).toEqual(["tiktok", "youtube"]);
    expect(v.lastPostedAt).toBe(daysAgo(8));
  });

  it("keeps a video whose last post is 3 days old (inside the wait)", () => {
    const v = judgeVideo(facts({ publications: [pub("youtube"), pub("tiktok", { postedAt: daysAgo(3) })] }));
    expect(keptFor(v)).toBe("waiting");
  });

  it("counts the wait from the newest post, not the oldest", () => {
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube", { postedAt: daysAgo(30) }), pub("tiktok", { postedAt: daysAgo(6) })] })))).toBe("waiting");
  });

  it("keeps a video when one platform failed", () => {
    expect(
      keptFor(
        judgeVideo(facts({ publications: [pub("youtube"), pub("tiktok", { status: "failed", postedAt: null, platformUrl: null, platformPostId: null })] })),
      ),
    ).toBe("failed");
  });

  it("keeps a video that is still scheduled or uploading", () => {
    const queued = pub("tiktok", { status: "queued", postedAt: null, platformUrl: null, platformPostId: null });
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), queued] })))).toBe("still-scheduled");
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), { ...queued, status: "posting" }] })))).toBe("still-scheduled");
  });

  it("keeps a video that was never scheduled", () => {
    expect(keptFor(judgeVideo(facts({ publications: [], manualPosts: [] })))).toBe("not-scheduled");
  });

  it("keeps a video that is not marked published", () => {
    const f = facts();
    expect(keptFor(judgeVideo({ ...f, video: { ...f.video, status: "approved" } }))).toBe("not-scheduled");
  });

  it("keeps a video with a cancelled post", () => {
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), pub("tiktok", { status: "skipped", postedAt: null })] })))).toBe("cancelled");
  });

  it("keeps a video with an unconfirmed post: no link, gone from the platform, or only visible to the owner", () => {
    const noLink = pub("tiktok", { platformPostId: null, platformUrl: null });
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), noLink] })))).toBe("unconfirmed");
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), pub("tiktok", { missingSince: daysAgo(2) })] })))).toBe("unconfirmed");
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), pub("tiktok", { privacy: "private" })] })))).toBe("unconfirmed");
  });

  it("keeps a video whose post recorded by hand has no link", () => {
    const manual: CleanupManualPost = { platform: "tiktok", url: "", createdAt: daysAgo(10) };
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube")], manualPosts: [manual] })))).toBe("unconfirmed");
  });

  it("counts a hand-recorded post with a link as posted", () => {
    const manual: CleanupManualPost = { platform: "tiktok", url: "https://tiktok.com/@a/video/1", createdAt: daysAgo(10) };
    expect(judgeVideo(facts({ publications: [pub("youtube")], manualPosts: [manual] })).action).toBe("delete");
  });

  it("keeps a video that is missing from a platform its project has a channel on", () => {
    const v = judgeVideo(facts({ projectPlatforms: ["youtube", "tiktok", "instagram"] }));
    expect(keptFor(v)).toBe("platform-missing");
    expect(v.action === "keep" && v.detail).toContain("instagram");
  });

  it("does not let an older failed attempt block a channel that was retried and posted", () => {
    const retried = pub("tiktok", { accountId: "acc_tt", createdAt: daysAgo(9) });
    const oldFail = pub("tiktok", { accountId: "acc_tt", status: "failed", postedAt: null, createdAt: daysAgo(12) });
    expect(judgeVideo(facts({ publications: [pub("youtube"), oldFail, retried] })).action).toBe("delete");
  });

  it("keeps a video whose latest attempt on a channel is newer than its post and failed", () => {
    const posted = pub("tiktok", { accountId: "acc_tt", createdAt: daysAgo(12) });
    const later = pub("tiktok", { accountId: "acc_tt", status: "failed", postedAt: null, createdAt: daysAgo(9) });
    expect(keptFor(judgeVideo(facts({ publications: [pub("youtube"), posted, later] })))).toBe("failed");
  });

  it("keeps a video whose file key is shared with another row", () => {
    expect(keptFor(judgeVideo(facts({ sharedKeys: new Set(["videos/vid_1-abc.mp4"]) })))).toBe("shared-file");
  });

  it("keeps a shared poster or preview and deletes the rest", () => {
    const v = judgeVideo(facts({ sharedKeys: new Set(["posters/vid_1-abc.jpg"]) }));
    expect(v.action === "delete" && keysToDelete(v.objects)).toEqual(["videos/vid_1-abc.mp4", "previews/vid_1-abc.mp4"]);
  });

  it("never deletes a key outside the video folders (a sound, an image, a voiceover)", () => {
    const f = facts();
    expect(keptFor(judgeVideo({ ...f, video: { ...f.video, fileKey: "sounds/abc.mp3" } }))).toBe("not-ours");
    const v = judgeVideo({ ...f, video: { ...f.video, posterKey: "assets/abc.png", previewKey: "voiceovers/x.mp3" } });
    expect(v.action === "delete" && keysToDelete(v.objects)).toEqual(["videos/vid_1-abc.mp4"]);
  });

  it("keeps an archived video and a video that has no file", () => {
    const f = facts();
    expect(keptFor(judgeVideo({ ...f, video: { ...f.video, archived: true } }))).toBe("not-ours");
    expect(keptFor(judgeVideo({ ...f, video: { ...f.video, fileKey: null } }))).toBe("not-ours");
  });

  it("honours the wait setting", () => {
    expect(judgeVideo(facts({ waitDays: 10 })).action).toBe("keep");
    expect(judgeVideo(facts({ waitDays: 0 })).action).toBe("delete");
  });
});

describe("objectKeysOf", () => {
  it("lists the keys a video has, without gaps", () => {
    expect(objectKeysOf({ fileKey: "videos/a.mp4", posterKey: null, previewKey: "previews/a.mp4" })).toEqual(["videos/a.mp4", "previews/a.mp4"]);
  });
});
