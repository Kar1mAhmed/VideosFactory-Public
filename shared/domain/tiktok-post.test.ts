// A TikTok post's settings and the checks TikTok's posting rules ask for (shared/domain/tiktok-post.ts).
import { describe, expect, it } from "vitest";
import { parseTikTokPostOptions, tiktokCommercialLabel, tiktokPostProblem, type TikTokCreator } from "./tiktok-post";

const creator: TikTokCreator = {
  nickname: "Cats",
  username: "cats",
  avatarUrl: "",
  privacyOptions: ["PUBLIC_TO_EVERYONE", "SELF_ONLY"],
  commentDisabled: false,
  duetDisabled: false,
  stitchDisabled: false,
  maxDurationSec: 60,
};

describe("tiktokPostProblem", () => {
  it("asks for an audience first: there is no default", () => {
    expect(tiktokPostProblem(undefined)).toBe("Choose who can see the TikTok post.");
    expect(tiktokPostProblem({ allowComments: true })).toBe("Choose who can see the TikTok post.");
    expect(tiktokPostProblem({ privacy: "PUBLIC_TO_EVERYONE" })).toBeNull();
  });

  it("refuses an audience the account does not allow", () => {
    expect(tiktokPostProblem({ privacy: "FOLLOWER_OF_CREATOR" }, creator)).toMatch(/cannot post to "Followers"/);
  });

  it("needs Your brand or Branded content once commercial content is on, and branded content cannot be Only me", () => {
    expect(tiktokPostProblem({ privacy: "PUBLIC_TO_EVERYONE", disclose: true })).toMatch(/Commercial content is on/);
    expect(tiktokPostProblem({ privacy: "PUBLIC_TO_EVERYONE", disclose: true, yourBrand: true })).toBeNull();
    expect(tiktokPostProblem({ privacy: "SELF_ONLY", disclose: true, brandedContent: true })).toMatch(/cannot be "Only me"/);
    // Ticked while commercial content was off: it does not count.
    expect(tiktokPostProblem({ privacy: "SELF_ONLY", disclose: false, brandedContent: true })).toBeNull();
  });

  it("refuses a video longer than the account may post", () => {
    expect(tiktokPostProblem({ privacy: "SELF_ONLY" }, creator, 61_000)).toBe("The video is 61 seconds long; this TikTok account can post up to 60 seconds.");
    expect(tiktokPostProblem({ privacy: "SELF_ONLY" }, creator, 60_000)).toBeNull();
  });
});

describe("parseTikTokPostOptions", () => {
  it("keeps a valid audience and turns anything that is not true into off", () => {
    expect(parseTikTokPostOptions({ privacy: "SELF_ONLY", allowComments: true, allowDuet: "yes" })).toEqual({
      privacy: "SELF_ONLY",
      allowComments: true,
      allowDuet: false,
      allowStitch: false,
      disclose: false,
      yourBrand: false,
      brandedContent: false,
    });
  });

  it("drops the brand choices when commercial content is off", () => {
    expect(parseTikTokPostOptions({ privacy: "PUBLIC_TO_EVERYONE", disclose: false, brandedContent: true })?.brandedContent).toBe(false);
    expect(parseTikTokPostOptions({ privacy: "PUBLIC_TO_EVERYONE", disclose: true, brandedContent: true })?.brandedContent).toBe(true);
  });

  it("is null without a known audience", () => {
    expect(parseTikTokPostOptions(null)).toBeNull();
    expect(parseTikTokPostOptions({})).toBeNull();
    expect(parseTikTokPostOptions({ privacy: "EVERYONE" })).toBeNull();
  });
});

describe("tiktokCommercialLabel", () => {
  it("names the label TikTok puts on the post", () => {
    expect(tiktokCommercialLabel({ disclose: false, yourBrand: true })).toBeNull();
    expect(tiktokCommercialLabel({ disclose: true, yourBrand: true })).toBe('Your video will be labelled "Promotional content".');
    expect(tiktokCommercialLabel({ disclose: true, yourBrand: true, brandedContent: true })).toBe('Your video will be labelled "Paid partnership".');
  });
});
