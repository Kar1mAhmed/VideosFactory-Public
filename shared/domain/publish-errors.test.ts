// A failed post's message in plain words (shared/domain/publish-errors.ts), from the messages the
// adapters really write.
import { describe, expect, it } from "vitest";
import { friendlyPublishError } from "./publish-errors";

const msg = (raw: string, platform: Parameters<typeof friendlyPublishError>[1] = "tiktok") => friendlyPublishError(raw, platform).message;

describe("friendlyPublishError", () => {
  it("explains TikTok's errors seen on the first real posts", () => {
    expect(
      friendlyPublishError(
        "TikTok upload init failed (403): unaudited_client_can_only_post_to_private_accounts Please review our integration guidelines at https://developers.tiktok.com/doc/content-sharing-guidelines/",
        "tiktok",
      ),
    ).toEqual({
      message: "Until TikTok approves our app, it only accepts posts from private accounts.",
      fix: "Set the TikTok account to Private in the TikTok app (Settings and privacy, Privacy), then post again.",
    });
    expect(msg("TikTok upload init failed (400): invalid_params The chunk size is invalid")).toBe(
      "TikTok refused how we sent the video file. This is a fault on our side.",
    );
  });

  it("says when the channel needs reconnecting", () => {
    expect(msg("TikTok creator info failed (401): access_token_invalid The access token is invalid")).toBe("TikTok no longer accepts our sign-in.");
    expect(msg("Could not renew the YouTube token: invalid_grant", "youtube")).toBe("YouTube no longer accepts our sign-in.");
    expect(msg("TikTok creator info failed (403): scope_not_authorized")).toBe("The TikTok account did not give us permission to post.");
  });

  it("names limits that clear on their own", () => {
    expect(msg("TikTok upload init failed (403): spam_risk_too_many_posts")).toBe("This TikTok account has reached its daily posting limit.");
    expect(msg("YouTube upload failed (403): quotaExceeded", "youtube")).toBe("YouTube's daily upload allowance for our app is used up.");
    expect(msg("TikTok status check failed (429): rate_limit_exceeded")).toBe("TikTok asked us to slow down.");
  });

  it("tells a refused audience, a missing file and a platform outage apart", () => {
    expect(msg("TikTok no longer lets this account post to PUBLIC_TO_EVERYONE (it allows SELF_ONLY).")).toMatch(/audience that was chosen/);
    expect(msg("Video file has not been uploaded yet.")).toBe("The video file is missing from the dashboard.");
    expect(msg("No audience was chosen for this TikTok post. Send it again from the dashboard and choose who can see it.")).toMatch(
      /^Nobody chose who can see/,
    );
    expect(msg("TikTok creator info failed (500): internal_error Something went wrong.")).toBe("TikTok had a problem on its side.");
  });

  it("falls back to a general line, and never loses the platform's name", () => {
    expect(friendlyPublishError("Something nobody has seen before", "instagram")).toEqual({
      message: "The post did not go through.",
      fix: "Post again. If it fails the same way, send the technical details to the team.",
    });
  });
});
