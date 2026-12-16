// A video's Platforms tab (in the video dialog): per platform where it is posted, the platform
// check's verdict, and every action. While a post is due or uploading it refreshes itself, so
// "Uploading" and "Posted" appear when the server says so. Send to channels opens the send dialog
// (on the Publishing page for the team, in place for a creator: SendToChannels).
import { useCallback } from "react";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { invalidate } from "../../../lib/query";
import { VIDEOS_KEY, getVideo } from "../../media";
import { useAcknowledgeCheck, useChecks, useVideosBusy } from "../hooks";
import { PlatformPostsRow } from "./PlatformPostsRow";
import { SendToChannels } from "./SendToChannels";
import { useRefreshWhile } from "../../../lib/hooks";

export interface PlatformsPanelProps {
  video: VideoWithPublishState;
  onChange: (v: VideoWithPublishState) => void;
}

export function PlatformsPanel({ video, onChange }: PlatformsPanelProps) {
  const checks = useChecks(video.id);
  const ack = useAcknowledgeCheck(video.id);
  const platforms = video.platforms ?? [];

  // After a person's own action: the video, and the lists that show it.
  const changed = useCallback(
    async (fresh?: VideoWithPublishState) => {
      void invalidate(VIDEOS_KEY);
      if (fresh) onChange(fresh);
      // A failed read leaves the dialog as it was; the action itself already said how it went.
      else
        await getVideo(video.id).then(
          (r) => onChange(r.video),
          () => {},
        );
    },
    [onChange, video.id],
  );
  // While a post uploads or is due within minutes, only this video is read again; the lists catch up
  // on their own refresh.
  useRefreshWhile(
    useVideosBusy([video]),
    () =>
      getVideo(video.id)
        .then((r) => onChange(r.video))
        .catch(() => {}),
    5_000,
  );

  const live = platforms.filter((p) => p.state === "posted").length;
  const canSend = video.status === "approved" || video.status === "published";
  return (
    <div className="pchecks">
      <div className="pchecks-head">
        <strong className={`small ${live ? "plive" : "pneed"}`}>
          Live on {live} of {platforms.length} platforms
        </strong>
        {canSend ? <SendToChannels video={video} onSent={() => void changed()} /> : <span className="small muted">Approve it to send it to channels.</span>}
      </div>
      <div className="prows">
        {platforms.map((p) => (
          <PlatformPostsRow
            key={p.platform}
            p={p}
            video={video}
            check={checks.data?.find((c) => c.platform === p.platform)}
            onChanged={changed}
            onAcknowledge={(platform) => void ack.run(platform)}
            acknowledging={ack.pending}
          />
        ))}
      </div>
      {checks.error && !checks.data ? <p className="small pub-error">Could not load the platform checks: {checks.error}</p> : null}
    </div>
  );
}
