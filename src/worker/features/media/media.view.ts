// Voiceover and video rows as the dashboard and the tools see them (shared/contracts/media.ts).
import { normalizeCaptions } from "../../../../shared/domain/captions";
import type { VideoView, VoiceoverView } from "../../../../shared/contracts/media";
import { parseJson } from "../../platform/db";
import { avatarUrl } from "../auth";
import type { VideoRow } from "./videos.repo";
import type { VoiceoverRow } from "./voiceovers.repo";

export const voiceoverView = (r: VoiceoverRow): VoiceoverView => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project_name ?? "",
  videoId: r.video_id,
  videoTitle: r.video_title ?? null,
  scriptId: r.script_id ?? null,
  title: r.title,
  script: r.script,
  language: r.language,
  voiceId: r.voice_id,
  voiceName: r.voice_name,
  model: r.model,
  settings: parseJson<Record<string, unknown>>(r.settings_json, {}),
  durationMs: r.duration_ms,
  hasFile: Boolean(r.file_key),
  size: r.size,
  notes: r.notes,
  createdByName: r.created_by_name ?? null,
  createdByAvatarUrl: r.created_by_user_id ? avatarUrl(r.created_by_user_id, r.created_by_avatar_key) : null,
  createdAt: r.created_at,
  provider: r.provider ?? "",
  jobStatus: r.job_status ?? null,
  jobAccount: r.job_account ?? null,
  jobError: r.job_error ?? "",
  hasWords: Boolean(r.words_key),
});

export const videoView = (r: VideoRow): VideoView => ({
  id: r.id,
  projectId: r.project_id,
  projectName: r.project_name ?? "",
  title: r.title,
  description: r.description,
  script: r.script,
  status: r.status,
  durationMs: r.duration_ms,
  width: r.width,
  height: r.height,
  fps: r.fps,
  hasFile: Boolean(r.file_key),
  hasPoster: Boolean(r.poster_key),
  size: r.size,
  voiceoverId: r.voiceover_id,
  scriptId: r.script_id ?? null,
  styleName: r.style_name,
  styleVersion: r.style_version,
  sounds: parseJson<string[]>(r.sounds_json, []),
  images: parseJson<string[]>(r.images_json ?? "[]", []),
  captions: normalizeCaptions(parseJson(r.captions_json ?? "{}", {})),
  notes: r.notes,
  sourceId: r.source_id ?? null,
  sourceVersion: r.source_version ?? null,
  fileRemovedAt: r.file_removed_at ?? null,
  fileRemovedReason: r.file_removed_reason === "auto-cleanup" ? "auto-cleanup" : r.file_removed_at ? "manual" : null,
  hasPreview: Boolean(r.preview_key),
  createdByName: r.created_by_name ?? null,
  createdByAvatarUrl: r.created_by_user_id ? avatarUrl(r.created_by_user_id, r.created_by_avatar_key) : null,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});
