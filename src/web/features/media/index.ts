// The media feature's public surface (videos and voiceovers): its pages, the lists a project's tabs
// show, the video dialog, and the video reads other features share (same keys, same cache).
// Everything else in features/media is private to it.
import { lazyModule } from "../../lib/lazy";

export const mediaPagesModule = lazyModule(() => import("./pages"));

export { VIDEOS_KEY, VOICEOVERS_KEY, getVideo, listVideos, saveVideo, videoFileUrl, videoKey, videoPosterUrl, videosKey, voiceoverFileUrl } from "./api";
