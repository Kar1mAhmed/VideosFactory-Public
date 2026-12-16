// A publication as the dashboard and Claude see it.
import type { PublicationView } from "../../../../shared/contracts/publishing";
import type { PublicationRow } from "./publications.repo";

export const publicationView = (r: PublicationRow): PublicationView => ({
  id: r.id,
  videoId: r.video_id,
  accountId: r.account_id,
  accountName: r.account_name ?? "",
  views: r.views ?? null,
  platform: r.platform,
  status: r.status,
  privacy: r.privacy,
  platformPostId: r.platform_post_id,
  platformUrl: r.platform_url,
  scheduledFor: r.scheduled_for,
  startedAt: r.started_at,
  postedAt: r.posted_at,
  error: r.error,
  retryCount: r.retry_count,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/** What "Post now" answers for an id that does not exist (it never throws). */
export const missingPublicationView = (id: string): PublicationView => ({
  id,
  videoId: "",
  accountId: "",
  platform: "youtube",
  accountName: "",
  views: null,
  status: "failed",
  privacy: "public",
  platformPostId: null,
  platformUrl: null,
  scheduledFor: null,
  startedAt: null,
  postedAt: null,
  error: "Publication not found.",
  retryCount: 0,
  createdAt: "",
  updatedAt: "",
});
