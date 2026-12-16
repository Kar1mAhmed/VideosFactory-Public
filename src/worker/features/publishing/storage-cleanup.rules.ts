// The rules of the storage cleanup, pure: which published videos lose their file in R2. A video's
// file goes only when every platform it is meant for has a confirmed live post, the last one
// older than the wait period, and no object of it is used by anything else. When anything is
// unclear the file is kept: a deleted object cannot be brought back.
import type { CleanupKeepReason } from "../../../../shared/contracts/storage-cleanup";
import type { Platform } from "../../../../shared/domain/platforms";

/** Folders only a video row writes to, each key starting with the video's own id (media.files.ts). Anything else in a key column is not ours to delete. */
export const VIDEO_FOLDER = { file: "videos/", poster: "posters/", preview: "previews/" } as const;
const isOwnKey = (key: string | null, folder: string, videoId: string): key is string => Boolean(key) && (key as string).startsWith(`${folder}${videoId}-`);

export interface CleanupVideo {
  id: string;
  title: string;
  status: string;
  archived: boolean;
  fileKey: string | null;
  posterKey: string | null;
  previewKey: string | null;
  size: number;
}

/** One attempt to post the video to one channel (a publications row). */
export interface CleanupPublication {
  accountId: string;
  platform: Platform;
  status: "queued" | "posting" | "posted" | "failed" | "skipped";
  privacy: "public" | "unlisted" | "private";
  platformPostId: string | null;
  platformUrl: string | null;
  /** When it went live; set only for a posted one. */
  postedAt: string | null;
  /** Set when the platform no longer returned the post at the last stats read. */
  missingSince: string | null;
  createdAt: string;
}

/** A post a person recorded by hand. */
export interface CleanupManualPost {
  platform: Platform;
  url: string;
  createdAt: string;
}

export interface CleanupFacts {
  video: CleanupVideo;
  publications: CleanupPublication[];
  manualPosts: CleanupManualPost[];
  /** Platforms the video's project has a channel on: it is meant for each of them. */
  projectPlatforms: Platform[];
  /** Keys of this video's objects that something else also refers to (computed only when needed). */
  sharedKeys: ReadonlySet<string>;
  now: Date;
  waitDays: number;
}

/** What goes: the object keys to delete and the row columns to clear. A null key stays where it is. */
export interface CleanupObjects {
  file: string;
  poster: string | null;
  preview: string | null;
}

export type CleanupVerdict =
  { action: "delete"; objects: CleanupObjects; lastPostedAt: string; platforms: Platform[] } | { action: "keep"; reason: CleanupKeepReason; detail: string };

const keep = (reason: CleanupKeepReason, detail: string): CleanupVerdict => ({ action: "keep", reason, detail });

const DAY_MS = 24 * 60 * 60 * 1000;

/** The newest attempt per channel: an older failed attempt that a retry replaced no longer counts. */
function latestPerChannel(list: CleanupPublication[]): CleanupPublication[] {
  const latest = new Map<string, CleanupPublication>();
  for (const p of list) {
    const seen = latest.get(p.accountId);
    if (!seen || p.createdAt > seen.createdAt) latest.set(p.accountId, p);
  }
  return [...latest.values()];
}

/** A post is confirmed when the platform gave back its id or link, it was not seen gone, and it is not "Only me". */
function confirmedLive(p: CleanupPublication): boolean {
  return p.status === "posted" && Boolean(p.platformPostId || p.platformUrl) && !p.missingSince && p.privacy !== "private" && Boolean(p.postedAt);
}

/** The objects of the video that the cleanup may delete, or why none may. */
function ownObjects(v: CleanupVideo, shared: ReadonlySet<string>): CleanupObjects | CleanupVerdict {
  if (!isOwnKey(v.fileKey, VIDEO_FOLDER.file, v.id))
    return keep("not-ours", `The file key "${v.fileKey ?? ""}" is not one of this video's own (${VIDEO_FOLDER.file}${v.id}-…).`);
  if (shared.has(v.fileKey)) return keep("shared-file", `The file ${v.fileKey} is used by another row.`);
  const own = (key: string | null, folder: string) => (isOwnKey(key, folder, v.id) && !shared.has(key) && key !== v.fileKey ? key : null);
  return { file: v.fileKey, poster: own(v.posterKey, VIDEO_FOLDER.poster), preview: own(v.previewKey, VIDEO_FOLDER.preview) };
}

/**
 * Whether the video's file may be deleted now. The order of the checks is the order of the
 * reasons a person reads: no file, not published, never scheduled, then each unfinished or failed
 * post, an unconfirmed one, a platform without a post, the wait, and last the objects themselves.
 */
export function judgeVideo(f: CleanupFacts): CleanupVerdict {
  const v = f.video;
  if (!v.fileKey) return keep("not-ours", "The video has no file.");
  if (v.archived) return keep("not-ours", "The video is archived.");
  if (v.status !== "published") return keep("not-scheduled", `The video is ${v.status}, not published.`);

  const channels = latestPerChannel(f.publications);
  if (!channels.length && !f.manualPosts.length) return keep("not-scheduled", "No post was ever scheduled or recorded.");

  const open = channels.filter((p) => p.status === "queued" || p.status === "posting");
  if (open.length) return keep("still-scheduled", `${open.map((p) => p.platform).join(", ")}: ${open[0].status === "queued" ? "scheduled" : "uploading"}.`);
  const failed = channels.filter((p) => p.status === "failed");
  if (failed.length) return keep("failed", `${[...new Set(failed.map((p) => p.platform))].join(", ")}: the last attempt failed.`);
  const cancelled = channels.filter((p) => p.status === "skipped");
  if (cancelled.length) return keep("cancelled", `${[...new Set(cancelled.map((p) => p.platform))].join(", ")}: cancelled.`);

  const unconfirmedPosts = channels.filter((p) => p.status === "posted" && !confirmedLive(p));
  const unconfirmedManual = f.manualPosts.filter((m) => !m.url);
  if (unconfirmedPosts.length || unconfirmedManual.length) {
    const platforms = [...new Set([...unconfirmedPosts.map((p) => p.platform), ...unconfirmedManual.map((m) => m.platform)])];
    return keep("unconfirmed", `${platforms.join(", ")}: posted, but no link, seen gone, or only visible to the owner.`);
  }

  // Every platform the video is meant for (its project's channels, and any it was sent to) needs a live post.
  const live = [
    ...channels.map((p) => ({ platform: p.platform, at: p.postedAt as string })),
    ...f.manualPosts.map((m) => ({ platform: m.platform, at: m.createdAt })),
  ];
  const liveOn = new Set(live.map((l) => l.platform));
  const targets = new Set<Platform>([...f.projectPlatforms, ...liveOn]);
  const missing = [...targets].filter((p) => !liveOn.has(p));
  if (missing.length) return keep("platform-missing", `Not posted on ${missing.join(", ")}.`);

  const lastPostedAt = live.reduce((a, l) => (l.at > a ? l.at : a), "");
  const eligibleAt = new Date(lastPostedAt).getTime() + f.waitDays * DAY_MS;
  if (!Number.isFinite(eligibleAt)) return keep("unconfirmed", "A post has no readable time.");
  if (f.now.getTime() < eligibleAt)
    return keep("waiting", `The last post went live ${lastPostedAt.slice(0, 10)}; the file goes after ${new Date(eligibleAt).toISOString().slice(0, 10)}.`);

  const objects = ownObjects(v, f.sharedKeys);
  if ("action" in objects) return objects;
  return { action: "delete", objects, lastPostedAt, platforms: [...liveOn].sort() };
}

/** The keys a video's file, poster and preview copy use, for the shared-use check. */
export const objectKeysOf = (v: Pick<CleanupVideo, "fileKey" | "posterKey" | "previewKey">): string[] =>
  [v.fileKey, v.posterKey, v.previewKey].filter((k): k is string => Boolean(k));

/** The keys a delete verdict removes, in the order they are deleted. */
export const keysToDelete = (o: CleanupObjects): string[] => [o.file, o.poster, o.preview].filter((k): k is string => Boolean(k));
