// The main cell of a publishing row: the video's frame, its title as the row's button, and the
// project, length and "uploading" when the file is still arriving.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { mediaLength } from "../../../lib/format";
import { TextButton, Thumb } from "../../../ui";
import { videoPosterUrl } from "../../media";

export interface VideoTitleCellProps {
  video: VideoWithPublishState;
  /** Opens the row's dialog. */
  onOpen: (video: VideoWithPublishState) => void;
}

export function VideoTitleCell({ video: v, onOpen }: VideoTitleCellProps) {
  return (
    <span className="pub-video">
      <Thumb src={v.hasPoster ? videoPosterUrl(v.id) : null} />
      <span className="pub-video-text">
        <TextButton className="t-name" dir="auto" onClick={() => onOpen(v)}>
          {v.title}
        </TextButton>
        <span className="t-sub">
          {v.projectName}
          {v.durationMs ? ` · ${mediaLength(v.durationMs)}` : ""}
          {!v.hasFile && !v.fileRemovedAt ? <span className="pub-uploading"> · file uploading…</span> : null}
        </span>
      </span>
    </span>
  );
}
