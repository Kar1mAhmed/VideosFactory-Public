// The Publishing page's rules: a video's platforms narrowed to the chosen scope, which view
// (count tile) a video belongs to, and the counts on the tiles.
import type { SocialAccountView } from "../../../../shared/contracts/publishing";
import { platformState, type PlatformPublish } from "../../../../shared/domain/publishing";
import type { VideoWithPublishState } from "../../../../shared/contracts/media";
import type { Scope, View } from "./hooks";

const isApproved = (v: VideoWithPublishState) => v.status === "approved" || v.status === "published";

/** The video's platforms narrowed to the scope: only the chosen platform, only the chosen channel. */
export function scopedPlatforms(v: VideoWithPublishState, s: Scope): PlatformPublish[] {
  return (v.platforms ?? [])
    .filter((p) => !s.platform || p.platform === s.platform)
    .map((p) => {
      const channels = s.channel ? p.channels.filter((c) => c.accountId === s.channel) : p.channels;
      return { ...p, channels, state: platformState(channels) };
    });
}

export type VideoView = Exclude<View, "channels">;

/** Which views a video shows in, within the scope. A video can be live on one channel and failed on another. */
export function viewsOf(v: VideoWithPublishState, s: Scope): Record<VideoView, boolean> {
  const channels = scopedPlatforms(v, s).flatMap((p) => p.channels);
  const live = channels.some((c) => c.state === "posted");
  const pending = channels.some((c) => c.state === "scheduled" || c.state === "posting");
  const failed = channels.some((c) => c.state === "failed");
  return { review: v.status === "review", ready: isApproved(v) && !live && !pending && !failed, scheduled: pending, failed, live };
}

export const inProject = (videos: VideoWithPublishState[], s: Scope) => videos.filter((v) => !s.project || v.projectId === s.project);

/** Channels in the scope's project and platform (the channel choice itself is not applied). */
export const channelsInScope = (accounts: SocialAccountView[], s: Scope) =>
  accounts.filter((a) => (!s.project || a.projectId === s.project) && (!s.platform || a.platform === s.platform));

export function countViews(videos: VideoWithPublishState[], accounts: SocialAccountView[], s: Scope): Record<View, number> {
  const counts: Record<View, number> = { review: 0, ready: 0, scheduled: 0, failed: 0, live: 0, channels: 0 };
  for (const v of inProject(videos, s)) {
    const views = viewsOf(v, s);
    for (const k of ["review", "ready", "scheduled", "failed", "live"] as const) if (views[k]) counts[k] += 1;
  }
  counts.channels = channelsInScope(accounts, s).length;
  return counts;
}

/** Per channel: how many videos are live, waiting and failed on it. */
export function channelStats(videos: VideoWithPublishState[]) {
  const stats = new Map<string, { live: number; pending: number; failed: number }>();
  for (const v of videos)
    for (const p of v.platforms ?? [])
      for (const c of p.channels) {
        if (!c.accountId) continue;
        const s = stats.get(c.accountId) ?? { live: 0, pending: 0, failed: 0 };
        if (c.state === "posted") s.live += 1;
        if (c.state === "scheduled" || c.state === "posting") s.pending += 1;
        if (c.state === "failed") s.failed += 1;
        stats.set(c.accountId, s);
      }
  return stats;
}
