// A failed post's message in words a person can act on. The publisher keeps the platform's own
// message (codes and all) on the publication, which the team and Claude sessions need; the
// dashboard shows this plain version first and the original under "Technical details".
// Matched by the codes and phrases the adapters write (src/worker/integrations/*, the error tables
// in docs/platforms/*.md). Anything unknown gets a general line; the original is never lost.
import { PLATFORM_LABELS, type Platform } from "./platforms";

export interface FriendlyError {
  /** What went wrong, in one sentence. */
  message: string;
  /** What to do about it. */
  fix: string;
}

interface Rule {
  test: RegExp;
  error: (name: string) => FriendlyError;
}

const RULES: Rule[] = [
  // Sign-in and permissions: the channel needs a person.
  {
    test: /\(401\)|access_token_invalid|invalid_token|invalid_grant|Invalid Credentials|expired or revoked|token (has been|has|is) (expired|revoked)|^Could not renew the \w+ token|^No access token/i,
    error: (name) => ({ message: `${name} no longer accepts our sign-in.`, fix: "Reconnect the channel on the project's Distribution tab, then post again." }),
  },
  {
    test: /scope_not_authorized|insufficientPermissions|forbidden\b|\[code (10|2\d\d)\]/i,
    error: (name) => ({
      message: `The ${name} account did not give us permission to post.`,
      fix: "Reconnect the channel and allow every permission it asks for, then post again.",
    }),
  },
  {
    test: /auth_removed/i,
    error: (name) => ({ message: `The ${name} account removed our access while the video was uploading.`, fix: "Reconnect the channel, then post again." }),
  },
  // TikTok before its app review.
  {
    test: /unaudited_client_can_only_post_to_private_accounts/i,
    error: () => ({
      message: "Until TikTok approves our app, it only accepts posts from private accounts.",
      fix: "Set the TikTok account to Private in the TikTok app (Settings and privacy, Privacy), then post again.",
    }),
  },
  {
    test: /No audience was chosen for this TikTok post/i,
    error: () => ({
      message: "Nobody chose who can see this TikTok post, and TikTok does not let us choose for you.",
      fix: "Send the video again from the dashboard and pick the audience and settings.",
    }),
  },
  {
    test: /privacy_level_option_mismatch|no longer lets this account post to/i,
    error: () => ({
      message: "TikTok does not allow this account to post to the audience that was chosen.",
      fix: 'Send the video again and pick one of the audiences in the list (before TikTok approves our app, only "Only me").',
    }),
  },
  // Limits: they clear on their own.
  {
    test: /spam_risk_too_many_posts|uploadLimitExceeded|dailyLimitExceeded/i,
    error: (name) => ({ message: `This ${name} account has reached its daily posting limit.`, fix: "Post again tomorrow, or schedule it for tomorrow." }),
  },
  {
    test: /reached_active_user_cap/i,
    error: () => ({ message: "Our TikTok app has reached its daily limit of accounts that can post.", fix: "Post again tomorrow." }),
  },
  {
    test: /quotaExceeded|exceeded your quota/i,
    error: () => ({ message: "YouTube's daily upload allowance for our app is used up.", fix: "It resets every day: post again tomorrow." }),
  },
  {
    test: /rate_limit_exceeded|rateLimitExceeded|userRateLimitExceeded|\(429\)/i,
    error: (name) => ({ message: `${name} asked us to slow down.`, fix: "Wait a few minutes, then post again." }),
  },
  {
    test: /spam_risk_too_many_pending_share/i,
    error: () => ({ message: "Too many TikTok drafts are waiting in the app.", fix: "Post or delete the drafts in the TikTok app, then try again." }),
  },
  // The account or the post itself.
  {
    test: /spam_risk_user_banned_from_posting/i,
    error: () => ({
      message: "TikTok has stopped this account from posting.",
      fix: "Check the account in the TikTok app. Do not retry until TikTok lifts it.",
    }),
  },
  {
    test: /spam_risk_text/i,
    error: () => ({ message: "TikTok flagged the caption as spam.", fix: "Rewrite the caption (fewer hashtags, no repeated text), then post again." }),
  },
  {
    test: /spam_risk\b/i,
    error: () => ({ message: "TikTok refused this post as risky.", fix: "Change the caption or the video before posting again." }),
  },
  // The file.
  {
    test: /duration_check_failed/i,
    error: (name) => ({
      message: `The video is too long or too short for this ${name} account.`,
      fix: "Check the video's length against the account's limit.",
    }),
  },
  {
    test: /file_format_check_failed|frame_rate_check_failed|picture_size_check_failed/i,
    error: (name) => ({
      message: `${name} could not read the video file's format.`,
      fix: "Render it again as a 1080×1920 MP4 (H.264, 30 fps) and replace the file.",
    }),
  },
  {
    test: /chunk size is invalid|invalid_params|invalid_param\b/i,
    error: (name) => ({
      message: `${name} refused how we sent the video file. This is a fault on our side.`,
      fix: "Tell the team (with the technical details). Posting again will not help until it is fixed.",
    }),
  },
  {
    test: /Video file has not been uploaded yet|Video file not found in storage/i,
    error: () => ({ message: "The video file is missing from the dashboard.", fix: "Upload the video file again, then post." }),
  },
  {
    test: /Video must be approved before publishing/i,
    error: () => ({ message: "The video is not approved.", fix: "Approve it first, then post." }),
  },
  {
    test: /video_pull_failed|still processing the video after/i,
    error: (name) => ({
      message: `${name} did not finish taking the video in time.`,
      fix: `Check the ${name} account first: if the video is there, it posted. If not, post again.`,
    }),
  },
  {
    test: /\b5\d\d\b|internal_error|internal\b|timed? ?out|aborted|fetch failed|network/i,
    error: (name) => ({ message: `${name} had a problem on its side.`, fix: "Wait a few minutes, then post again." }),
  },
];

/** The plain version of a failed post's message. `platform` names the platform in the sentence. */
export function friendlyPublishError(raw: string, platform?: Platform): FriendlyError {
  const name = platform ? PLATFORM_LABELS[platform] : "The platform";
  const rule = RULES.find((r) => r.test.test(raw));
  if (rule) return rule.error(name);
  return { message: "The post did not go through.", fix: "Post again. If it fails the same way, send the technical details to the team." };
}
