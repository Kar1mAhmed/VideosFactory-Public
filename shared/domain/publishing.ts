// Where a video is published, per platform. The one shape every screen and the MCP tools read.
// The worker builds it (src/worker/features/publishing/publish-state.service.ts) from three things:
// the project's connected channels, the video's publications (posts the factory made or
// scheduled) and its manual posts (a person uploaded it by hand and recorded the link).

import type { Platform } from "./platforms";

/** posted: live on at least one channel. posting: uploading now. scheduled: queued for later.
 *  failed: the last attempt failed and nothing is live. none: not on this platform. */
export type PostState = "posted" | "posting" | "scheduled" | "failed" | "none";

export interface ChannelPost {
  /** The connected channel, or null for a post recorded by hand. */
  accountId: string | null;
  accountName: string;
  state: PostState;
  publicationId: string | null;
  manualId: string | null;
  url: string | null;
  /** When it was posted, or when it is scheduled for. */
  at: string | null;
  error: string;
  views: number | null;
  privacy: "unlisted" | "public" | "private" | null;
  retryCount: number;
}

export interface PlatformPublish {
  platform: Platform;
  state: PostState;
  channels: ChannelPost[];
}

export const POST_STATE_LABEL: Record<PostState, string> = {
  posted: "Posted",
  posting: "Posting",
  scheduled: "Scheduled",
  failed: "Failed",
  none: "Not posted",
};

// A platform shows its best news first: live anywhere wins, then an upload under way,
// then one waiting, then a failure. A channel that failed while another is live still
// shows on its own row.
const RANK: Record<PostState, number> = { posted: 0, posting: 1, scheduled: 2, failed: 3, none: 4 };
export const platformState = (channels: ChannelPost[]): PostState =>
  channels.reduce<PostState>((best, c) => (RANK[c.state] < RANK[best] ? c.state : best), "none");

/** "on YouTube, TikTok; scheduled on Instagram; not on Facebook" for text summaries. */
export function publishSummary(platforms: PlatformPublish[], labels: Record<Platform, string>): string {
  const group = (s: PostState) => platforms.filter((p) => p.state === s).map((p) => labels[p.platform]);
  return [
    group("posted").length ? `on ${group("posted").join(", ")}` : "",
    group("posting").length ? `uploading to ${group("posting").join(", ")}` : "",
    group("scheduled").length ? `scheduled on ${group("scheduled").join(", ")}` : "",
    group("failed").length ? `failed on ${group("failed").join(", ")}` : "",
    group("none").length ? `not on ${group("none").join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("; ");
}
