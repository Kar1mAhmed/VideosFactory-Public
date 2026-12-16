// A channel's health as the dashboard sees it.
import type { ChannelHealthView, ChannelIncidentView } from "../../../../shared/contracts/publishing";
import { PAYOUT } from "../../../../shared/domain/channel-health";
import type { ChannelHealth, ChannelIncidentRow } from "./health.service";

export const channelIncidentView = (r: ChannelIncidentRow & { active: boolean }): ChannelIncidentView => ({
  id: r.id,
  accountId: r.account_id,
  kind: r.kind,
  happenedOn: r.happened_on,
  note: r.note,
  createdBy: r.created_by,
  createdAt: r.created_at,
  resolvedAt: r.resolved_at,
  resolvedBy: r.resolved_by,
  active: r.active,
});

export const channelHealthView = (h: ChannelHealth): ChannelHealthView => {
  const payout = PAYOUT[h.account.platform];
  const reachOnly = payout === "reach_only";
  return {
    accountId: h.account.id,
    projectId: h.account.project_id,
    projectName: h.account.project_name ?? "",
    platform: h.account.platform,
    displayName: h.account.display_name,
    connection: h.account.status,
    status: h.result.status,
    reasons: h.result.reasons,
    statusSince: h.statusSince,
    monetization: {
      payout,
      state: reachOnly ? "unknown" : (h.stored?.monetization ?? "unknown"),
      note: reachOnly ? "" : (h.stored?.monetization_note ?? ""),
      setBy: reachOnly ? "" : (h.stored?.monetization_set_by ?? ""),
      setAt: reachOnly ? null : (h.stored?.monetization_set_at ?? null),
    },
    pace: {
      uploads24h: h.uploads24h,
      uploads7d: h.uploads7d,
      dailyLimit: h.limits.daily,
      weeklyLimit: h.limits.weekly,
      ownLimit: h.stored?.daily_limit != null,
    },
    originality: h.originality,
    warnShare: h.warnShare,
    incidents: h.incidents.map(channelIncidentView),
  };
};
