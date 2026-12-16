// Which failed posts flag the channel: real messages as the clients in integrations/ write them.
import { describe, expect, it } from "vitest";
import type { Platform } from "../../../../shared/domain/platforms";
import { isAccountProblem, isTemporaryFailure, tiktokPublicationPrivacy } from "./publications.rules";

const cases = (platform: Platform, list: [string, boolean][]) =>
  it.each(list)(`${platform}: %s → %s`, (message, flags) => expect(isAccountProblem(platform, message)).toBe(flags));

describe("isTemporaryFailure", () => {
  it.each([
    ["Google token request failed (503): Service Unavailable", true],
    ["Google token request failed (429): rate limited", true],
    ["fetch failed", true],
    ["Google token request failed (400): Token has been expired or revoked.", false],
    ["TikTok token refresh failed (401): invalid refresh token", false],
  ])("%s → %s", (message, temporary) => expect(isTemporaryFailure(message)).toBe(temporary));

  it("is never read as a problem with the account", () => {
    const message = "The Google token could not be renewed right now; it will be tried again. Google token request failed (503): Service Unavailable";
    expect(isAccountProblem("youtube", message)).toBe(false);
  });
});

describe("isAccountProblem", () => {
  describe("YouTube", () => {
    cases("youtube", [
      // Quota and limits: a 403 or 400 that has nothing to do with the channel.
      ['YouTube init failed (403): {"error":{"code":403,"message":"The request cannot be completed because you have exceeded your quota."}}', false],
      [
        'YouTube init failed (403): {\n  "error": {\n    "code": 403,\n    "message": "The request cannot be completed because you have exceeded your \\u003ca href=\\"/youtube/v3/getting-started#quota\\"\\u003equota\\u003c/a\\u003e.",\n    "errors": [\n      {\n        "message": "The request cannot be completed because you have exceeded your \\u003ca href=\\"/youtube/v3/getti [reason: quotaExceeded]',
        false,
      ],
      [
        'YouTube init failed (403): {"error":{"code":403,"message":"Rate Limit Exceeded","errors":[{"domain":"usageLimits","reason":"rateLimitExceeded"}]}}',
        false,
      ],
      ['YouTube init failed (403): {"error":{"code":403,"message":"User Rate Limit Exceeded","errors":[{"reason":"userRateLimitExceeded"}]}}', false],
      ['YouTube init failed (403): {"error":{"code":403,"message":"Daily Limit Exceeded","errors":[{"reason":"dailyLimitExceeded"}]}}', false],
      [
        'YouTube init failed (400): {"error":{"code":400,"message":"The user has exceeded the number of videos they may upload.","errors":[{"reason":"uploadLimitExceeded"}]}}',
        false,
      ],
      // The request or the file, a server error, an unknown 403.
      [
        'YouTube init failed (400): {"error":{"code":400,"message":"The request metadata specifies an invalid video title.","errors":[{"reason":"invalidTitle"}]}}',
        false,
      ],
      ['YouTube init failed (403): {"error":{"code":403,"message":"Privacy setting is invalid.","errors":[{"reason":"forbiddenPrivacySetting"}]}}', false],
      ["YouTube upload failed (400): Invalid file", false],
      ["YouTube upload kept failing after 5 resumes at 40%: HTTP 503", false],
      ["The YouTube upload session expired. Retry to start a new one.", false],
      ['YouTube init failed (500): {"error":{"code":500,"message":"Backend Error"}}', false],
      ["YouTube init failed (403): Forbidden", false],
      ["Video file has not been uploaded yet.", false],
      ["Video must be approved before publishing.", false],
      // The sign-in or the channel.
      ["YouTube init failed (401): Invalid Credentials", true],
      ['YouTube init failed (401): {"error":{"code":401,"message":"Request had invalid authentication credentials.","errors":[{"reason":"authError"}]}}', true],
      [
        'YouTube init failed (403): {"error":{"code":403,"message":"Request had insufficient authentication scopes.","errors":[{"message":"Insufficient Permission","domain":"global","reason":"insufficientPermissions"}],"status":"PERMISSION_DENIED"}}',
        true,
      ],
      ['YouTube init failed (403): {"error":{"code":403,"message":"Forbidden","errors":[{"reason":"forbidden"}]}}', true],
      ['YouTube init failed (403): {"error":{"code":403,"message":"The channel is suspended.","errors":[{"reason":"channelSuspended"}]}}', true],
      ["YouTube init failed (401): Unauthorized [reason: youtubeSignupRequired]", true],
      ["Could not renew the Google token. Reconnect the account with Google. Google token request failed (400): Token has been expired or revoked.", true],
      ["No access token stored for this YouTube account.", true],
    ]);
  });

  describe("TikTok", () => {
    cases("tiktok", [
      ["TikTok creator info failed (401): access_token_invalid The access token is invalid or not found in the request.", true],
      ["TikTok upload init failed (401): scope_not_authorized The user did not authorize the scope required for completing this request.", true],
      ["TikTok upload init failed (403): spam_risk_user_banned_from_posting The user is banned from making new posts.", true],
      ["TikTok upload init failed (403): unaudited_client_can_only_post_to_private_accounts Please review our integration guidelines.", true],
      ["Could not renew the TikTok token. Reconnect the account with TikTok. TikTok token renewal failed (400): invalid_grant", true],
      ["TikTok creator info failed (200): spam_risk_too_many_posts The daily post cap is reached.", false],
      ["TikTok upload init failed (403): reached_active_user_cap The daily quota for active publishing users from your client is reached.", false],
      ["TikTok upload init failed (429): rate_limit_exceeded The API rate limit was exceeded.", false],
      ["TikTok upload init failed (403): privacy_level_option_mismatch privacy_level is not in the creator's privacy_level_options.", false],
      ["TikTok publish failed: spam_risk_text", false],
      ["TikTok publish failed: file_format_check_failed", false],
      ["TikTok upload of part 1/1 failed (500): ", false],
      ["TikTok creator info failed (500): internal_error Something went wrong.", false],
      ["TikTok is still processing the video after 5 minutes. Check the TikTok app before retrying, or it may post twice.", false],
    ]);
  });

  describe("Instagram", () => {
    cases("instagram", [
      [
        'Instagram container failed (400): {"error":{"message":"Error validating access token: Session has expired on Friday, 11-Dec-26 10:00:00 PST.","type":"OAuthException","code":190,"error_subcode":463,"fbtrace_id":"A1b2"}}',
        true,
      ],
      [
        'Instagram container failed (400): {"error":{"message":"Invalid OAuth access token - Cannot parse access token","type":"OAuthException","code":190}}',
        true,
      ],
      [
        'Instagram publish failed (403): {"error":{"message":"(#10) Application does not have permission for this action","type":"OAuthException","code":10,"fbtrace_id":"x"}}',
        true,
      ],
      [
        'Instagram container failed (403): {"error":{"message":"(#200) Requires instagram_business_content_publish permission","type":"OAuthException","code":200}}',
        true,
      ],
      ["Instagram container error: The user is not authorised [code 190, subcode 460]", true],
      [
        'Instagram publish failed (400): {"error":{"message":"Application request limit reached","type":"OAuthException","is_transient":true,"code":4,"fbtrace_id":"x"}}',
        false,
      ],
      ['Instagram container failed (400): {"error":{"message":"(#32) Page request limit reached","type":"OAuthException","code":32}}', false],
      [
        'Instagram publish failed (400): {"error":{"message":"The media is not ready for publishing, please wait for a moment","type":"OAuthException","code":9007,"error_subcode":2207027}}',
        false,
      ],
      ['Instagram container failed (400): {"error":{"message":"Invalid parameter","type":"OAuthException","code":100,"error_subcode":2207026}}', false],
      ["Instagram container processing failed.", false],
      ["Instagram container failed (503): Service unavailable", false],
      ['Instagram publish failed (500): {"error":{"message":"An unknown error has occurred.","type":"OAuthException","code":1}}', false],
    ]);
  });

  describe("Facebook", () => {
    cases("facebook", [
      [
        'Facebook Reels start failed (400): {"error":{"message":"Error validating access token: Session has expired","type":"OAuthException","code":190}}',
        true,
      ],
      [
        'Facebook Reels start failed (403): {"error":{"message":"(#200) The user hasn\'t authorized the application to perform this action","type":"OAuthException","code":200}}',
        true,
      ],
      ["Facebook upload failed (401): Unauthorized", true],
      ['Facebook finish failed (400): {"error":{"message":"(#17) User request limit reached","type":"OAuthException","code":17}}', false],
      ['Facebook finish failed (400): {"error":{"message":"(#100) The parameter title is too long","type":"OAuthException","code":100}}', false],
      ["Facebook could not process the Reel: The video is too short", false],
      ["Facebook upload failed (500): Internal Server Error", false],
    ]);
  });
});

describe("tiktokPublicationPrivacy", () => {
  it("maps TikTok's audiences to the publication's privacy", () => {
    expect(tiktokPublicationPrivacy("PUBLIC_TO_EVERYONE")).toBe("public");
    expect(tiktokPublicationPrivacy("FOLLOWER_OF_CREATOR")).toBe("unlisted");
    expect(tiktokPublicationPrivacy("MUTUAL_FOLLOW_FRIENDS")).toBe("unlisted");
    expect(tiktokPublicationPrivacy("SELF_ONLY")).toBe("private");
  });
});
