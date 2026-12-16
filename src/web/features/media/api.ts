// The media calls: videos (with where each is posted) and voiceovers. The
// only place a /videos or /voiceovers URL is written on the web side.
import type {
  VideoListResponse,
  VideoPatchInput,
  VideoResponse,
  VideoWithStateResponse,
  VoiceoverListResponse,
  VoiceoverResponse,
} from "../../../../shared/contracts/media";
import { request } from "../../lib/http";

// ---------- videos ----------

/** Prefix of every video query key (lists, one video, its checks). */
export const VIDEOS_KEY = "/videos";
export const videosKey = (projectId?: string) => `/videos${projectId ? `?project=${encodeURIComponent(projectId)}` : ""}`;
export const listVideos = (projectId?: string) => request<VideoListResponse>("GET", videosKey(projectId));

export const videoKey = (id: string) => `/videos/${id}`;
export const getVideo = (id: string) => request<VideoWithStateResponse>("GET", videoKey(id));
export const saveVideo = (id: string, patch: VideoPatchInput) => request<VideoResponse>("PATCH", `/videos/${id}`, patch);
/** Deletes the MP4 only; the video, its poster, preview copy, source and posts stay. */
export const removeVideoFile = (id: string) => request<VideoResponse>("POST", `/videos/${id}/remove-file`);
/** Takes the whole video off the dashboard. */
export const removeVideo = (id: string) => request<OkResponse>("DELETE", `/videos/${id}`);

// The files are cached a day by the browser, and a video's file and poster can be replaced in place
// (replace_video_file): pass the video's updatedAt as `version` so a new file gets a new URL.
const versioned = (params: string[], version?: string) => {
  const all = version ? [...params, `v=${encodeURIComponent(version)}`] : params;
  return all.length ? `?${all.join("&")}` : "";
};
export const videoFileUrl = (id: string, download = false, version?: string) => `/api/videos/${id}/file${versioned(download ? ["download=1"] : [], version)}`;
export const videoPosterUrl = (id: string, version?: string) => `/api/videos/${id}/poster${versioned([], version)}`;

// ---------- voiceovers ----------

/** Prefix of every voiceover query key. */
export const VOICEOVERS_KEY = "/voiceovers";
export const voiceoversKey = (projectId?: string) => `/voiceovers${projectId ? `?project=${encodeURIComponent(projectId)}` : ""}`;
export const listVoiceovers = (projectId?: string) => request<VoiceoverListResponse>("GET", voiceoversKey(projectId));
/** Reads one voiceover; asking also lets the server notice a voice job that went quiet. */
export const getVoiceover = (id: string) => request<VoiceoverResponse>("GET", `/voiceovers/${id}`);
export const removeVoiceover = (id: string) => request<OkResponse>("DELETE", `/voiceovers/${id}`);
export const voiceoverFileUrl = (id: string, download = false) => `/api/voiceovers/${id}/file${download ? "?download=1" : ""}`;
import type { OkResponse } from "../../../../shared/contracts/common";
