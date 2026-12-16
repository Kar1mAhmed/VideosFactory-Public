// The Notes tab of a video: Claude's notes and the library sounds and images it used.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { Chip } from "../../../ui";

export interface VideoNotesTabProps {
  video: VideoWithPublishState;
}

export function VideoNotesTab({ video }: VideoNotesTabProps) {
  return (
    <div className="stack">
      {video.notes ? (
        <div>
          <span className="label">Notes from Claude</span>
          <p className="prose vm-notes" dir="auto">
            {video.notes}
          </p>
        </div>
      ) : null}
      {video.sounds.length ? (
        <div>
          <span className="label">Sounds used</span>
          <div className="media-marks">
            {video.sounds.map((s) => (
              <Chip key={s} tone="soft" className="mono">
                {s}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      {video.images.length ? (
        <div>
          <span className="label">Images used</span>
          <div className="media-marks">
            {video.images.map((s) => (
              <Chip key={s} tone="soft" className="mono">
                {s}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
