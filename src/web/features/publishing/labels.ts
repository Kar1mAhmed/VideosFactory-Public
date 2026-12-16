// How platforms and post states are shown: names, the two-letter marks, the glyph and word of
// each state, and one line of detail per platform. One look for every screen that shows them.
import type { CheckView, PlatformRuleView } from "../../../../shared/contracts/publishing";
import type { StatusTone } from "../../ui";
import type { HealthStatus, IncidentKind, MonetizationState, PayoutMode } from "../../../../shared/domain/channel-health";
import type { Platform } from "../../../../shared/domain/platforms";
import type { PlatformPublish, PostState } from "../../../../shared/domain/publishing";
import { statNumber, teamTime } from "../../lib/format";

export { PLATFORM_LABELS } from "../../../../shared/domain/platforms";

export const PLATFORM_SHORT: Record<PlatformPublish["platform"], string> = { youtube: "YT", tiktok: "TT", instagram: "IG", facebook: "FB" };

/** The glyph beside a state; the colour never stands alone ("not posted" is the grey outline, no glyph). */
export const STATE_MARK: Record<PostState, string> = { posted: "✓", posting: "↑", scheduled: "◷", failed: "!", none: "" };

/** The word for a state. "Uploading" is shown only when the server says the upload has started. */
export const STATE_LABEL: Record<PostState, string> = { posted: "Posted", posting: "Uploading", scheduled: "Scheduled", failed: "Failed", none: "Not posted" };

/** The platform check's verdict in words. */
export const VERDICT_LABEL: Record<CheckView["verdict"], string> = { pass: "Ready", warn: "Publish with care", fail: "Not workable" };

/** A rule's level in words, and its tone on the Rules page. */
export const RULE_LEVEL_LABEL: Record<PlatformRuleView["level"], string> = { fail: "Blocks", warn: "Warns", info: "Info" };
export const RULE_LEVEL_TONE: Record<PlatformRuleView["level"], StatusTone> = { fail: "danger", warn: "warn", info: "info" };

/** A registry row's status in words. "retired" reads as off: the gate skips the rule. */
export const RULE_STATUS_LABEL: Record<PlatformRuleView["status"], string> = { active: "On", proposed: "Proposed", retired: "Off", rejected: "Rejected" };

export const RULE_PLATFORM_LABEL: Record<PlatformRuleView["platform"], string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
  facebook: "Facebook",
  all: "All platforms",
};

/** The first scheduled time of a platform's channels, if any. */
export const nextScheduled = (p: PlatformPublish) => p.channels.flatMap((c) => (c.state === "scheduled" && c.at ? [c.at] : [])).sort()[0];

/** "Scheduled for 12 Dec 2026, 14:00 Cairo time", or "Posting within 5 minutes" once the time has passed. */
export const scheduledLine = (at: string | null | undefined) =>
  at && Date.parse(at) > Date.now() ? `Scheduled for ${teamTime(at)}` : "Posting within 5 minutes";

/** The link to the first live post of a platform. */
export const liveUrl = (p: PlatformPublish) => p.channels.find((c) => c.state === "posted" && c.url)?.url ?? null;

/** One line about a platform, for tooltips and the panel: "Posted on 2 channels · 1.2K views". */
export function platformLine(p: PlatformPublish): string {
  const live = p.channels.filter((c) => c.state === "posted");
  const views = live.reduce((n, c) => n + (c.views ?? 0), 0);
  const failed = p.channels.filter((c) => c.state === "failed");
  switch (p.state) {
    case "posted":
      return [
        live.length > 1
          ? `Posted on ${live.length} channels`
          : live[0]?.manualId
            ? "Posted by hand"
            : `Posted${live[0]?.accountName ? ` on ${live[0].accountName}` : ""}`,
        views ? `${statNumber(views)} views` : "",
        failed.length ? `${failed.length} failed` : "",
      ]
        .filter(Boolean)
        .join(" · ");
    case "posting":
      return "Uploading now";
    case "scheduled":
      return scheduledLine(nextScheduled(p));
    case "failed":
      return `Failed${failed[0]?.error ? `: ${failed[0].error}` : ""}`;
    default:
      return p.channels.length ? "Not posted" : "Not posted · no channel connected";
  }
}

/** Channel health: the word and tone of each status. */
export const HEALTH_LABEL: Record<HealthStatus, string> = { green: "Healthy", amber: "Watch", red: "At risk" };
export const HEALTH_TONE: Record<HealthStatus, "ok" | "warn" | "danger"> = { green: "ok", amber: "warn", red: "danger" };

/** How each platform pays our channels, as a short line. */
export const PAYOUT_LABEL: Record<PayoutMode, string> = { program: "Partner Program", invite: "Invite only", reach_only: "Reach only" };

/** A monetization state in the platform's own words: Facebook's programme is by invitation. */
export function monetizationLabel(platform: Platform, state: MonetizationState): string {
  if (platform === "facebook") {
    const fb: Record<MonetizationState, string> = {
      unknown: "Not set",
      not_eligible: "Not invited",
      eligible: "Invited",
      applied: "Expressed interest",
      monetized: "Monetized",
      suspended: "Suspended",
    };
    return fb[state];
  }
  const yt: Record<MonetizationState, string> = {
    unknown: "Not set",
    not_eligible: "Not eligible yet",
    eligible: "Eligible",
    applied: "Applied",
    monetized: "In YPP",
    suspended: "Suspended",
  };
  return yt[state];
}

export const INCIDENT_LABEL: Record<IncidentKind, string> = { strike: "Strike", warning: "Policy warning" };
