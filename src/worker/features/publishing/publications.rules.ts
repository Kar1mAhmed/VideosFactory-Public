// Whether a failed post means the channel itself needs a person (sign in again, grant a
// permission, fix the account) or only this attempt failed (a quota, a rate or upload limit, the
// file, the caption, the platform being down). Only the first flags the account, which then shows
// as needing reconnection; the second fails the publication alone. Read from the message the
// adapters throw: the HTTP status in brackets and the platform's own reason or code
// (docs/platforms/*.md, the error sections).
import type { PublicationPrivacy } from "../../../../shared/contracts/publishing";
import type { Platform } from "../../../../shared/domain/platforms";
import type { TikTokPrivacyLevel } from "../../../../shared/domain/tiktok-post";

// Never the account: the platform is busy or a limit is reached; it works again later on its own.
const LIMIT =
  /quotaExceeded|rateLimitExceeded|userRateLimitExceeded|dailyLimitExceeded|uploadLimitExceeded|exceeded your quota|rate_limit_exceeded|spam_risk_too_many_posts|spam_risk_too_many_pending_share|reached_active_user_cap|\(429\)/i;

// Our own messages and the renewal that failed: the account has no usable sign-in.
const ANY_PLATFORM = [
  /\(401\)/, // every adapter writes the HTTP status in brackets
  /^Could not renew the \w+ token/,
  /^No access token/,
  /\binvalid_grant\b/,
  /\binvalid_token\b/,
  /Invalid Credentials/i,
  /token (has been|has|is) (expired|revoked)|expired or revoked/i,
];

// YouTube's reasons (errors[].reason) that are about the channel or the grant (youtube.md 3.6).
const YOUTUBE_ACCOUNT_REASONS = [
  "authError",
  "expired",
  "invalidCredentials",
  "forbidden",
  "insufficientPermissions",
  "accountSuspended",
  "channelSuspended",
  "channelClosed",
  "youtubeSignupRequired",
];

// TikTok's error codes about the token, the granted scopes or the account's right to post (tiktok.md).
const TIKTOK_ACCOUNT_CODES =
  /\b(access_token_invalid|scope_not_authorized|spam_risk_user_banned_from_posting|unaudited_client_can_only_post_to_private_accounts)\b/;

// Meta Graph API error codes about the token or a permission: 190 invalid or expired token,
// 102 session, 10 and 200-299 permission not granted.
const META_ACCOUNT_CODES = new Set([190, 102, 10]);
const isMetaPermissionCode = (code: number) => META_ACCOUNT_CODES.has(code) || (code >= 200 && code <= 299);

/** The reasons YouTube gave: from its JSON body ("reason":"quotaExceeded") or the "[reason: …]" the client adds when the cut text lost them. */
function youtubeReasons(message: string): string[] {
  const inJson = [...message.matchAll(/"reason"\s*:\s*"([A-Za-z]+)"/g)].map((m) => m[1]);
  const added = /\[reason: ([^\]]+)\]/.exec(message)?.[1].split(/,\s*/) ?? [];
  return [...inJson, ...added];
}

/** Meta's error codes: from its JSON body ("code":190) or the "[code …]" the client adds. */
function metaCodes(message: string): number[] {
  const inJson = [...message.matchAll(/"code"\s*:\s*(\d+)/g)].map((m) => Number(m[1]));
  const added = [...message.matchAll(/\[code (\d+)/g)].map((m) => Number(m[1]));
  return [...inJson, ...added];
}

/** True only when the platform says the sign-in or a permission of the account is the problem. */
/** True when the platform did not answer properly (a 5xx, a rate limit, the network): trying again
 *  later can work, and nothing is wrong with the account. */
export const isTemporaryFailure = (message: string): boolean => /\((5\d\d|429)\)|fetch failed|network (error|connection)|timed out/i.test(message);

export function isAccountProblem(platform: Platform, message: string): boolean {
  if (LIMIT.test(message)) return false;
  if (ANY_PLATFORM.some((p) => p.test(message))) return true;
  switch (platform) {
    case "youtube":
      return youtubeReasons(message).some((r) => YOUTUBE_ACCOUNT_REASONS.includes(r));
    case "tiktok":
      return TIKTOK_ACCOUNT_CODES.test(message);
    case "instagram":
    case "facebook":
      return metaCodes(message).some(isMetaPermissionCode) || /Error validating access token/i.test(message);
  }
}

// ---- schedule times (schedule_video, reschedule_publication) ----
// The team schedules in Cairo time (src/web/lib/format.ts, TEAM_TZ). A session may give an
// instant with an offset or "Z", or a wall time ("2026-12-12T20:00") read in a named time zone,
// Cairo when none is given. The database stores UTC.

export const TEAM_TIME_ZONE = "Africa/Cairo";

/** How far in the past a schedule time may be before it is refused as a likely mistake. */
const PAST_GRACE_MS = 10 * 60 * 1000;

const WALL_TIME = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2}))?$/;
const WITH_OFFSET = /(Z|[+-]\d{2}:?\d{2})$/i;

function zoneParts(at: number, timeZone: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  );
  return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
}

/** Whether `timeZone` is an IANA zone name this runtime knows. */
export function isTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone });
    return true;
  } catch {
    return false;
  }
}

/**
 * A schedule time as UTC ISO text, or an error message. "now" (or empty) is `nowMs`. A value with
 * "Z" or an offset is that instant; a wall time is read in `timeZone` (Cairo by default).
 */
export function scheduleInstant(value: string, timeZone: string | undefined, nowMs: number): { iso: string } | { error: string } {
  const v = value.trim();
  if (!v || v.toLowerCase() === "now") return { iso: new Date(nowMs).toISOString() };
  const zone = timeZone?.trim() || TEAM_TIME_ZONE;
  let at: number;
  if (WITH_OFFSET.test(v)) {
    at = Date.parse(v);
  } else {
    const m = WALL_TIME.exec(v);
    if (!m)
      return {
        error: `"${v}" is not a time. Use "2026-12-12T20:00" (read in ${zone}), an ISO time with an offset such as "2026-12-12T20:00+02:00", or "now".`,
      };
    if (!isTimeZone(zone)) return { error: `"${zone}" is not a time zone. Use an IANA name such as Africa/Cairo.` };
    const wall = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0));
    // Read the wall time as UTC, then correct by the zone's offset at that instant; the second
    // pass settles a time next to a daylight-saving change (same as fromTeamInput on the page).
    at = wall;
    for (let i = 0; i < 2; i++) at += wall - zoneParts(at, zone);
  }
  if (Number.isNaN(at)) return { error: `"${v}" is not a valid time.` };
  if (at < nowMs - PAST_GRACE_MS) return { error: `${new Date(at).toISOString()} is in the past. Give a future time, or "now" to post right away.` };
  return { iso: new Date(at).toISOString() };
}

/** A UTC time as the team reads it: "12 Dec 2026, 20:00 Cairo time (18:00 UTC)". */
export function teamTimeLabel(iso: string | null): string {
  if (!iso) return "as soon as possible";
  const d = new Date(iso);
  const cairo = d.toLocaleString("en-GB", {
    timeZone: TEAM_TIME_ZONE,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return `${cairo} Cairo time (${iso.slice(11, 16)} UTC)`;
}

/** The publication's privacy for a TikTok audience: Everyone is public, Only me is private, and
 *  Friends or Followers (seen by some, not all) is unlisted. */
export function tiktokPublicationPrivacy(level: TikTokPrivacyLevel): PublicationPrivacy {
  if (level === "PUBLIC_TO_EVERYONE") return "public";
  if (level === "SELF_ONLY") return "private";
  return "unlisted";
}
