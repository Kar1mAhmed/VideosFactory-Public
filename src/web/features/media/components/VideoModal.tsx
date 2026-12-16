// A video opened in one screen (DESIGN.md "Detail modal"): on the left the sticky preview, the facts
// and the file actions; on the right the status, the description, then underline tabs for Platforms,
// Script, Source and Notes (only the tabs with content). The open tab is in the URL. The dialog reads
// the video through the cache, so a change here shows in the list behind it at once.
import { useRef } from "react";
import type { VideoWithPublishState, VideoWithStateResponse } from "../../../../../shared/contracts/media";
import { useUrlFields } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Modal, ScrollText, Tabs, type TabItem } from "../../../ui";
import { PlatformsPanel } from "../../publishing";
import { getVideo, videoKey } from "../api";
import { patchCachedVideo } from "../hooks";
import { VideoFacts } from "./VideoFacts";
import { VideoFileActions } from "./VideoFileActions";
import { VideoNotesTab } from "./VideoNotesTab";
import { VideoPreview } from "./VideoPreview";
import { VideoSourceTab } from "./VideoSourceTab";
import { VideoStatusControl } from "./VideoStatusControl";

export type VideoTab = "platforms" | "script" | "source" | "notes";

export interface VideoModalProps {
  /** The video as the list knows it; the dialog loads the latest behind it. */
  video: VideoWithPublishState;
  /** `changed` is true when something was saved, so a caller with its own list can reload it. */
  onClose: (changed: boolean) => void;
  initialTab?: VideoTab;
}

export function VideoModal({ video: opened, onClose, initialTab = "platforms" }: VideoModalProps) {
  const fresh = useQuery<VideoWithStateResponse>(videoKey(opened.id), () => getVideo(opened.id), { placeholder: { video: opened } });
  const video = fresh.data?.video ?? opened;
  const changed = useRef(false);
  const touched = () => {
    changed.current = true;
  };
  const [url, setUrl] = useUrlFields({ videoTab: initialTab });
  const live = video.platforms.filter((p) => p.state === "posted");

  const tabs: TabItem<VideoTab>[] = [
    { id: "platforms", label: `Platforms ${live.length}/${video.platforms.length || 4}` },
    ...(video.script ? [{ id: "script" as const, label: "Script" }] : []),
    { id: "source", label: video.sourceId ? "Source" : "Source (not saved)" },
    ...(video.notes || video.sounds.length || video.images.length ? [{ id: "notes" as const, label: "Notes and sounds" }] : []),
  ];
  const tab: VideoTab = tabs.some((t) => t.id === url.videoTab) ? (url.videoTab as VideoTab) : "platforms";
  // The open tab leaves the URL with the dialog, so the next video opens on Platforms.
  const close = (didChange = changed.current) => {
    setUrl({ videoTab: "" });
    onClose(didChange);
  };

  return (
    <Modal title={video.title} size="xl" className="video-modal-box" onClose={() => close()}>
      <div className="video-modal">
        <aside className="vm-side">
          <div className="vm-preview">
            <VideoPreview video={video} />
          </div>
          <VideoFacts video={video} />
          <div className="vm-files">
            <VideoFileActions video={video} onChanged={touched} onRemoved={() => close(true)} />
          </div>
        </aside>
        <div className="vm-main">
          <VideoStatusControl video={video} onChanged={touched} />
          {video.description ? (
            <p className="vm-desc" dir="auto">
              {video.description}
            </p>
          ) : null}
          <Tabs<VideoTab>
            label="Video details"
            variant="underline"
            value={tab}
            onChange={(t) => setUrl({ videoTab: t })}
            items={tabs}
            panelIdFor={(t) => `vm-panel-${t}`}
          />
          <div className="vm-panel" role="tabpanel" id={`vm-panel-${tab}`}>
            {tab === "platforms" ? (
              <PlatformsPanel
                video={video}
                // A poll tick or an action's answer; the panel refreshes the lists itself after an action,
                // so a tick alone does not count as a change.
                onChange={(v) => patchCachedVideo(video, v)}
              />
            ) : null}
            {tab === "script" ? <ScrollText size="tall">{video.script}</ScrollText> : null}
            {tab === "source" ? <VideoSourceTab video={video} /> : null}
            {tab === "notes" ? <VideoNotesTab video={video} /> : null}
          </div>
        </div>
      </div>
    </Modal>
  );
}
