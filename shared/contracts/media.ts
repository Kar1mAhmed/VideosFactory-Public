// What the voiceovers and videos API sends and receives: the voiceover and the video as the
// dashboard sees them, where a video is posted, and the bodies it accepts. Pure types and constants.
import type { Captions } from "../domain/captions";
import type { PublishStateView } from "./publishing";

export const VIDEO_STATUSES = ["draft", "review", "approved", "published"] as const;
export type VideoStatus = (typeof VIDEO_STATUSES)[number];

/** Where a voiceover made on the local voice models (Modal) stands. Null for other voiceovers. */
export const VOICEOVER_JOB_STATUSES = ["queued", "running", "ready", "failed"] as const;
export type VoiceoverJobStatus = (typeof VOICEOVER_JOB_STATUSES)[number];

export interface VoiceoverView {
  id: string;
  projectId: string;
  projectName: string;
  videoId: string | null;
  videoTitle: string | null;
  scriptId: string | null;
  title: string;
  script: string;
  language: string;
  voiceId: string;
  voiceName: string;
  model: string;
  settings: Record<string, unknown>;
  durationMs: number | null;
  hasFile: boolean;
  size: number;
  notes: string;
  createdByName: string | null;
  /** The photo of the person who made it, or null to show their initials. */
  createdByAvatarUrl: string | null;
  createdAt: string;
  /** "modal" for a voiceover made on the local voice models, "" otherwise. */
  provider: string;
  jobStatus: VoiceoverJobStatus | null;
  jobAccount: string | null;
  jobError: string;
  hasWords: boolean;
}

export interface VideoView {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  description: string;
  script: string;
  status: VideoStatus;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  fps: number | null;
  hasFile: boolean;
  hasPoster: boolean;
  size: number;
  voiceoverId: string | null;
  scriptId: string | null;
  styleName: string;
  styleVersion: number | null;
  /** Slugs of the library sounds used. */
  sounds: string[];
  /** Slugs of the library images used. */
  images: string[];
  captions: Captions;
  notes: string;
  sourceId: string | null;
  sourceVersion: number | null;
  fileRemovedAt: string | null;
  /** Why the file is gone: "auto-cleanup" after it was posted everywhere, "manual" when a person removed it; null while it is there. */
  fileRemovedReason: "auto-cleanup" | "manual" | null;
  hasPreview: boolean;
  createdByName: string | null;
  /** The photo of the person who made it, or null to show their initials. */
  createdByAvatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * A video with where it is posted, per platform (GET /api/videos, GET /api/videos/:id).
 * `publications` is the raw list behind `platforms`, newest first.
 */
export interface VideoWithPublishState extends VideoView, PublishStateView {}

/** GET /api/voiceovers */
export interface VoiceoverListResponse {
  voiceovers: VoiceoverView[];
}
/** GET /api/voiceovers/:id, PATCH /api/voiceovers/:id, POST /api/voiceovers/generate */
export interface VoiceoverResponse {
  voiceover: VoiceoverView;
}
/** GET /api/videos */
export interface VideoListResponse {
  videos: VideoWithPublishState[];
}
/** PATCH /api/videos/:id, POST /api/videos/:id/remove-file */
export interface VideoResponse {
  video: VideoView;
}
/** GET /api/videos/:id */
export interface VideoWithStateResponse {
  video: VideoWithPublishState;
}
/** The signed upload links of a voiceover or video file, and the direct-upload complete link. */
export interface MediaUploadResponse {
  ok: true;
  size: number;
}

/** Body of PATCH /api/voiceovers/:id: a missing field keeps its value. */
export interface VoiceoverPatchInput {
  title?: string;
  notes?: string;
}

/** Body of PATCH /api/videos/:id: a missing field keeps its value. */
export interface VideoPatchInput {
  title?: string;
  description?: string;
  script?: string;
  status?: VideoStatus;
  durationMs?: number | null;
  fps?: number | null;
  sounds?: string[];
  images?: string[];
  captions?: Captions;
  notes?: string;
}
