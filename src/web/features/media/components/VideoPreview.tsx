// The video itself at the top of its dialog: the file, the small preview copy after the file was
// deleted, or the poster with a line saying why nothing plays.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { when } from "../../../lib/format";
import { videoFileUrl, videoPosterUrl } from "../api";

export interface VideoPreviewProps {
  video: VideoWithPublishState;
}

export function VideoPreview({ video }: VideoPreviewProps) {
  const poster = video.hasPoster ? videoPosterUrl(video.id, video.updatedAt) : undefined;
  if (video.hasFile || (video.fileRemovedAt && video.hasPreview))
    return (
      <>
        <video
          key={video.hasFile ? "file" : "preview"}
          className="vm-video"
          controls
          playsInline
          preload="metadata"
          poster={poster}
          src={videoFileUrl(video.id, false, video.updatedAt)}
        />
        {video.fileRemovedAt ? <p className="small muted">Preview copy. The full file was removed {when(video.fileRemovedAt)}.</p> : null}
      </>
    );
  if (video.fileRemovedAt)
    return (
      <div className="v-missing muted small">
        {poster ? <img className="vm-poster" src={poster} alt="" /> : null}
        {video.fileRemovedReason === "auto-cleanup"
          ? `File removed after publishing (${when(video.fileRemovedAt)}). The published links are below.`
          : `The file was removed ${when(video.fileRemovedAt)} to save storage. Claude can render it again from the source.`}
      </div>
    );
  return <div className="v-missing muted small">Claude registered this video and has not uploaded the file yet.</div>;
}
