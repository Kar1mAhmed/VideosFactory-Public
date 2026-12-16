// A video's file actions: Download, and at the bottom the two destructive ones as small red links,
// each asking first in words: delete the MP4 only (once published with a source), or remove the
// whole video from the dashboard.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { fileSize } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { Button, buttonClass, useConfirm } from "../../../ui";
import { removeVideo, removeVideoFile, videoFileUrl } from "../api";
import { dropCachedVideo, patchCachedVideo } from "../hooks";

export interface VideoFileActionsProps {
  video: VideoWithPublishState;
  /** The file was deleted (the video stays). */
  onChanged: () => void;
  /** The whole video was removed. */
  onRemoved: () => void;
}

export function VideoFileActions({ video, onChanged, onRemoved }: VideoFileActionsProps) {
  const confirm = useConfirm();
  const canRemoveFile = video.hasFile && Boolean(video.sourceId) && video.status === "published";
  const dropFile = useAction(() => removeVideoFile(video.id), {
    success: "MP4 deleted. The video and its source are kept.",
    onSuccess: ({ video: saved }) => {
      patchCachedVideo(video, saved);
      onChanged();
    },
  });
  const dropVideo = useAction(() => removeVideo(video.id), {
    success: "Video removed",
    onSuccess: () => {
      dropCachedVideo(video);
      onRemoved();
    },
  });

  const askDropFile = async () => {
    const preview = video.hasPreview ? "The small preview copy keeps playing here." : "There is no preview copy, so nothing will play here afterwards.";
    const ok = await confirm(
      "Delete the MP4 only",
      `The ${fileSize(video.size)} file of "${video.title}" is deleted from storage and cannot be brought back. ${preview} The video, its posts and its source stay, so Claude can render it again.`,
    );
    if (ok) void dropFile.run();
  };
  const askDropVideo = async () => {
    const ok = await confirm(
      "Remove the whole video",
      `"${video.title}" leaves the dashboard. Posts already on YouTube, TikTok and the rest are not deleted there. Its voiceover stays under Voiceovers.`,
    );
    if (ok) void dropVideo.run();
  };

  return (
    <>
      {video.hasFile ? (
        <a className={buttonClass({ block: true })} href={videoFileUrl(video.id, true, video.updatedAt)}>
          Download
        </a>
      ) : null}
      <div className="vm-danger">
        {video.hasFile ? (
          canRemoveFile ? (
            <div className="vm-act">
              <Button variant="danger" size="sm" pending={dropFile.pending} onClick={() => void askDropFile()}>
                Delete the MP4 only ({fileSize(video.size)})
              </Button>
              <span className="small muted">Frees storage. The video, its posts and source stay; Claude can render it again.</span>
            </div>
          ) : (
            <span className="small muted">
              Once it is published{video.sourceId ? "" : " and its source is saved"}, the MP4 can be deleted to free storage while the video stays.
            </span>
          )
        ) : null}
        <div className="vm-act">
          <Button variant="danger" size="sm" pending={dropVideo.pending} onClick={() => void askDropVideo()}>
            Remove the whole video
          </Button>
          <span className="small muted">Takes it off the dashboard. Posts already on the platforms are not touched.</span>
        </div>
      </div>
    </>
  );
}
