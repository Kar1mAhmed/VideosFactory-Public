// The Source tab of a video: the source id a person quotes to Claude, a link to the package, and the
// ready requests (Edit, Translate, Reuse). Without a source, what to ask Claude instead.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { IdChip, LinkButton } from "../../../ui";
import { AskClaude, sourcePrompts } from "../../sources";

export interface VideoSourceTabProps {
  video: VideoWithPublishState;
}

export function VideoSourceTab({ video }: VideoSourceTabProps) {
  if (!video.sourceId)
    return (
      <p className="small muted">
        The code of this video was not saved, so it can only be changed by rebuilding it. Ask Claude to "save the source of video {video.id}" while the code is
        still on the render machine.
      </p>
    );
  return (
    <div className="stack">
      <div className="row">
        <IdChip label="Source" value={video.sourceId} />
        {video.sourceVersion ? <span className="muted small">v{video.sourceVersion}</span> : null}
        <LinkButton variant="ghost" size="sm" to={`/sources/${video.sourceId}${video.sourceVersion ? `?version=${video.sourceVersion}` : ""}`}>
          Open source
        </LinkButton>
      </div>
      <AskClaude label="Ask Claude to work on it" requests={sourcePrompts(video.sourceId, video.title)} />
    </div>
  );
}
