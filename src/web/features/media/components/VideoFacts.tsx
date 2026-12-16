// The short facts under a video's preview: project, style, format, when it was made.
import { Link } from "react-router-dom";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { mediaLength, fileSize, when } from "../../../lib/format";

export interface VideoFactsProps {
  video: VideoWithPublishState;
}

export function VideoFacts({ video }: VideoFactsProps) {
  const format = [mediaLength(video.durationMs), video.width && video.height ? `${video.width}×${video.height}` : "", video.hasFile ? fileSize(video.size) : ""]
    .filter(Boolean)
    .join(" · ");
  return (
    <dl className="vm-facts">
      <dt>Project</dt>
      <dd>
        <Link to={`/projects/${video.projectId}`}>{video.projectName}</Link>
      </dd>
      {video.styleName ? (
        <>
          <dt>Style</dt>
          <dd>
            {video.styleName}
            {video.styleVersion ? <span className="muted"> v{video.styleVersion}</span> : null}
          </dd>
        </>
      ) : null}
      <dt>Format</dt>
      <dd>{format || <span className="muted">Unknown</span>}</dd>
      <dt>Made</dt>
      <dd>
        {when(video.createdAt)}
        {video.createdByName ? <span className="muted"> by {video.createdByName}</span> : null}
      </dd>
    </dl>
  );
}
