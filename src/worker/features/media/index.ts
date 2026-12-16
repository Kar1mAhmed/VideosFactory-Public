// What other features and the app may use from media. Import from here, never from a file inside the folder.
// Media owns the voiceovers and videos tables: other features change them only through these functions.
export type { VideoOfSourceRow, VideoRow } from "./videos.repo";
export type { VoiceoverRow } from "./voiceovers.repo";
export { OUTPUT_RULE } from "./media.markdown";
export { NO_SOURCE, checkCaptionsForReview, removedFileMessage, replaceRefusal } from "./media.rules";
export { videoView, voiceoverView } from "./media.view";
export {
  attachDirectUpload,
  attachVideoFile,
  countVideosByStatus,
  countVideosOnDay,
  countVideosWithoutFile,
  createVideo,
  deleteVideoObjectsAfterPublishing,
  deleteStoredVideoFile,
  findActiveVideo,
  findVideoSource,
  getVideoRow,
  linkSourceToVideo,
  listPublishedVideosWithFiles,
  listVideos,
  listVideosOfPackage,
  recentVideoScripts,
  replaceDirectUpload,
  replaceVideoFile,
  setApprovedVideoPublished,
  setRenderDetails,
  setVideoUnpublished,
  setVideoPublished,
  updateVideo,
  videoScripts,
} from "./videos.service";
export {
  countVoiceovers,
  createVoiceover,
  getVoiceoverRow,
  listVoiceoverFiles,
  markJobFailed,
  markJobQueued,
  markJobReady,
  markJobRunning,
  setWordTimings,
} from "./voiceovers.service";
