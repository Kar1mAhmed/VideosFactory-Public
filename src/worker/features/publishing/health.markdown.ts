// Channel health for Claude: one section per channel with its status, why, and the numbers, and
// what to do about red and amber before anything is published to it.
import { PAYOUT } from "../../../../shared/domain/channel-health";
import { PLATFORM_LABELS } from "../../../../shared/domain/platforms";
import type { ChannelHealth } from "./health.service";

const STATUS_WORD = { green: "GREEN", amber: "AMBER", red: "RED" } as const;

function monetizationLine(h: ChannelHealth): string {
  const payout = PAYOUT[h.account.platform];
  if (payout === "reach_only") return "reach only (this platform does not pay our Egypt-based channels)";
  const state = (h.stored?.monetization ?? "unknown").replace("_", " ");
  const note = h.stored?.monetization_note ? ` (${h.stored.monetization_note})` : "";
  return `${payout === "program" ? "YouTube Partner Program" : "Content Monetization (invite only)"}: ${state}${note}`;
}

function channelSection(h: ChannelHealth): string {
  const a = h.account;
  const overlap = h.originality.averageOverlap;
  const active = h.incidents.filter((i) => i.active);
  return [
    `## ${PLATFORM_LABELS[a.platform]} · ${a.display_name || "Unnamed channel"} — ${STATUS_WORD[h.result.status]}`,
    `Project: ${a.project_name ?? a.project_id} · channel id \`${a.id}\``,
    "",
    ...h.result.reasons.map((r) => `- ${r}`),
    "",
    `- Monetization: ${monetizationLine(h)}`,
    `- Pace: ${h.uploads24h} uploads in 24 h (limit ${h.limits.daily}), ${h.uploads7d} in 7 days (limit ${h.limits.weekly})`,
    `- Originality: ${overlap == null ? "not enough posted videos yet" : `average script overlap ${Math.round(overlap * 100)}% over the last ${h.originality.videos} posted videos`}`,
    `- WARN share: ${h.warnShare.warned} of the last ${h.warnShare.published} posted videos went out with WARN verdicts`,
    `- Strikes and warnings counting now: ${active.length ? active.map((i) => `${i.kind} on ${i.happened_on}${i.note ? ` (${i.note})` : ""}`).join("; ") : "none"}`,
  ].join("\n");
}

export function channelHealthReport(list: ChannelHealth[]): string {
  if (!list.length) return "No connected channels in this scope.";
  return [
    "# Channel health",
    "",
    "RED: do not publish or schedule anything to this channel; tell the person why and stop. AMBER: say what is amber before publishing, and fix it in the video where you can (a different hook and structure for overlap, a later slot for pace). GREEN: go ahead.",
    "",
    list.map(channelSection).join("\n\n"),
  ].join("\n");
}
