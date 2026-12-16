// What the storage cleanup sends and receives (Settings, Configuration): the cleanup removes a
// video's file from R2 once the video is posted on every platform it is meant for. Pure types and
// constants, used by the Worker's views and the dashboard.

/** dry-run: only list what would be deleted. delete: really delete from R2 (cannot be undone). */
export const CLEANUP_MODES = ["dry-run", "delete"] as const;
export type CleanupMode = (typeof CLEANUP_MODES)[number];

/** Days to wait after a video's last confirmed post before its file may go. */
export const DEFAULT_CLEANUP_WAIT_DAYS = 7;
export const MAX_CLEANUP_WAIT_DAYS = 365;

/** Why a video's file was kept. */
export const CLEANUP_KEEP_REASONS = [
  "not-scheduled",
  "still-scheduled",
  "failed",
  "cancelled",
  "unconfirmed",
  "platform-missing",
  "waiting",
  "shared-file",
  "not-ours",
] as const;
export type CleanupKeepReason = (typeof CLEANUP_KEEP_REASONS)[number];

export const CLEANUP_KEEP_LABEL: Record<CleanupKeepReason, string> = {
  "not-scheduled": "Never posted or scheduled",
  "still-scheduled": "A post is still scheduled or uploading",
  failed: "A post failed",
  cancelled: "A post was cancelled",
  unconfirmed: "A post is not confirmed live",
  "platform-missing": "Not posted on every platform of its project",
  waiting: "Within the wait period",
  "shared-file": "Its file is used by something else",
  "not-ours": "Its file is not a video-only object",
};

/** Where the cleanup run came from: the daily cron, a person on the dashboard, or a tool. */
export type CleanupTrigger = "schedule" | "person" | "tool";

export interface CleanupCandidateView {
  videoId: string;
  title: string;
  /** Bytes the file, poster and preview copy take in R2. */
  bytes: number;
  /** When the last post went live. */
  lastPostedAt: string;
  /** The platforms it is live on. */
  platforms: string[];
  /** Set in delete mode once the objects were deleted; null in a dry run. */
  deletedAt: string | null;
}

export interface CleanupKeptView {
  videoId: string;
  title: string;
  reason: CleanupKeepReason;
  detail: string;
}

/** The result of one run, kept as the dashboard's "last run". */
export interface CleanupRunView {
  at: string;
  trigger: CleanupTrigger;
  /** True when nothing was deleted: the mode was dry-run, or the run was a dry run on request. */
  dryRun: boolean;
  /** Published videos that still had a file. */
  checked: number;
  /** The videos whose files would go (dry run) or went (delete), at most 100 listed. */
  candidates: CleanupCandidateView[];
  candidateCount: number;
  /** Bytes freed (delete) or that would be (dry run). */
  bytes: number;
  /** Candidates left for the next run because a run deletes at most this many files. */
  deferred: number;
  /** Kept videos, counted by reason. */
  keptByReason: Partial<Record<CleanupKeepReason, number>>;
  /** Up to 50 kept videos with the reason, for a person to check. */
  kept: CleanupKeptView[];
  /** Problems met while deleting (a video that changed meanwhile, an R2 error). */
  errors: string[];
}

export interface StorageCleanupView {
  mode: CleanupMode;
  waitDays: number;
  /** Most files one run deletes. */
  maxPerRun: number;
  lastRun: CleanupRunView | null;
}

export interface StorageCleanupInput {
  mode?: unknown;
  waitDays?: unknown;
}
