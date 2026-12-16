// Where a video stands. Draft, In review and Approved are set here and show at once (put back with
// a toast if the server refuses); Published is not a button: it follows the platforms.
import type { VideoStatus, VideoWithPublishState } from "../../../../../shared/contracts/media";
import { PLATFORM_LABELS } from "../../../../../shared/domain/platforms";
import { useAction } from "../../../lib/hooks";
import { Button, Chip, Tabs } from "../../../ui";
import { PlatformStrip } from "../../publishing";
import { saveVideo } from "../api";
import { patchCachedVideo } from "../hooks";
import { SETTABLE_STATUSES, STATUS_LABEL } from "../labels";

export interface VideoStatusControlProps {
  video: VideoWithPublishState;
  onChanged: () => void;
}

export function VideoStatusControl({ video, onChanged }: VideoStatusControlProps) {
  const live = video.platforms.filter((p) => p.state === "posted");
  const save = useAction(
    async (next: VideoStatus) => {
      const undo = patchCachedVideo(video, { status: next });
      try {
        const { video: saved } = await saveVideo(video.id, { status: next });
        patchCachedVideo(video, saved);
      } catch (error) {
        undo();
        throw error;
      }
      onChanged();
      return next;
    },
    { success: (next) => `Marked as ${STATUS_LABEL[next].toLowerCase()}` },
  );
  const setTo = (next: VideoStatus) => {
    if (next !== video.status) void save.run(next);
  };

  if (video.status === "published")
    return (
      <div className="vm-status">
        <div className="row">
          <Chip tone="ink">Published</Chip>
          {live.length ? <PlatformStrip platforms={video.platforms} /> : null}
        </div>
        {live.length ? (
          <p className="small muted">
            Live on {live.map((p) => PLATFORM_LABELS[p.platform]).join(", ")}. Published follows the platforms: it stays on while a post is live.
          </p>
        ) : (
          <div className="vm-warning">
            <p className="small">Marked published, but no post is recorded on any platform. Record where it went under Platforms, or move it back.</p>
            <Button variant="ghost" size="sm" pending={save.pending} onClick={() => setTo("approved")}>
              Move back to Approved
            </Button>
          </div>
        )}
      </div>
    );

  return (
    <div className="vm-status">
      <Tabs<VideoStatus>
        label="Status"
        size="sm"
        value={video.status}
        onChange={setTo}
        items={SETTABLE_STATUSES.map((s) => ({ id: s, label: STATUS_LABEL[s] }))}
      />
      <p className="small muted">
        {video.status === "approved"
          ? "Ready to post. It turns Published by itself once it is live on a platform."
          : "Published comes from the platforms: a video turns Published once it is posted."}
      </p>
    </div>
  );
}
