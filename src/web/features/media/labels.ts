// The words and tones of a video's status, and the "where posted" filter.
import type { VideoStatus, VideoWithPublishState } from "../../../../shared/contracts/media";
import type { StatusTone } from "../../ui";

export const STATUS_LABEL: Record<VideoStatus, string> = { draft: "Draft", review: "In review", approved: "Approved", published: "Published" };
export const STATUS_TONE: Record<VideoStatus, StatusTone> = { draft: "neutral", review: "warn", approved: "ok", published: "ink" };
/** The order of the status filter: what needs a person first. */
export const STATUS_ORDER: VideoStatus[] = ["review", "draft", "approved", "published"];
/** The statuses a person sets; Published comes from the platforms. */
export const SETTABLE_STATUSES: VideoStatus[] = ["draft", "review", "approved"];

/** A video is ready to post once approved; published once it is live somewhere. */
const isReady = (v: VideoWithPublishState) => v.status === "approved" || v.status === "published";
export const showsPlatforms = (v: VideoWithPublishState) => isReady(v) || v.platforms.some((p) => p.state !== "none");
export const isUploading = (v: VideoWithPublishState) => !v.hasFile && !v.fileRemovedAt && (v.status === "review" || v.status === "draft");

/** "on:youtube" = live on YouTube; "off:youtube" = ready but not live on YouTube; "" = any. */
export function postedWhere(v: VideoWithPublishState, where: string): boolean {
  if (!where) return true;
  const [mode, platform] = where.split(":");
  const live = v.platforms.find((p) => p.platform === platform)?.state === "posted";
  return mode === "on" ? live : isReady(v) && !live;
}
