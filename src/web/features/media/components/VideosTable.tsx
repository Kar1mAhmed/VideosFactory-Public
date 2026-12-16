// Videos as a table: poster, title with its source state, project, status and where it is posted,
// length, when made. The title opens the video's dialog; hovering it starts loading the video.
import { useMemo } from "react";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { mediaLength, when } from "../../../lib/format";
import { prefetchQuery } from "../../../lib/query";
import { Avatar, Chip, StatusChip, Table, TextButton, Thumb, type Column } from "../../../ui";
import { PlatformStrip } from "../../publishing";
import { getVideo, videoKey, videoPosterUrl } from "../api";
import { STATUS_TONE, STATUS_LABEL, isUploading, showsPlatforms } from "../labels";

export interface VideosTableProps {
  videos: VideoWithPublishState[];
  inProject: boolean;
  onOpen: (id: string) => void;
}

const prefetch = (id: string) => prefetchQuery(videoKey(id), () => getVideo(id));

export function VideosTable({ videos, inProject, onOpen }: VideosTableProps) {
  const columns = useMemo<Column<VideoWithPublishState>[]>(() => {
    const all: (Column<VideoWithPublishState> | null)[] = [
      {
        id: "frame",
        header: <span className="sr">Frame</span>,
        className: "t-play",
        label: "",
        cell: (v) => <Thumb size="lg" src={v.hasPoster ? videoPosterUrl(v.id, v.updatedAt) : null} />,
      },
      {
        id: "video",
        header: "Video",
        main: true,
        cell: (v) => (
          <>
            <TextButton className="t-name" dir="auto" onClick={() => onOpen(v.id)} onMouseEnter={() => prefetch(v.id)} onFocus={() => prefetch(v.id)}>
              {v.title}
            </TextButton>
            <span className="t-sub two" dir="auto">
              {isUploading(v) ? <span className="uploading-hint">Uploading… this list refreshes by itself</span> : v.description || "No description"}
            </span>
            <span className="media-marks">
              {v.sourceId ? <Chip tone="ok">Source saved</Chip> : <Chip tone="warn">No source</Chip>}
              {v.fileRemovedAt ? <Chip tone="soft">{v.fileRemovedReason === "auto-cleanup" ? "File removed after publishing" : "File removed"}</Chip> : null}
            </span>
          </>
        ),
      },
      inProject ? null : { id: "project", header: "Project", cell: (v) => v.projectName },
      {
        id: "status",
        header: "Status",
        cell: (v) => (
          <span className="media-status">
            <StatusChip tone={STATUS_TONE[v.status]}>{STATUS_LABEL[v.status]}</StatusChip>
            {showsPlatforms(v) ? <PlatformStrip platforms={v.platforms} /> : null}
          </span>
        ),
      },
      { id: "length", header: "Length", numeric: true, cell: (v) => mediaLength(v.durationMs) || <span className="muted">Unknown</span> },
      {
        id: "made",
        header: "Made",
        cell: (v) => (
          <span className="muted">
            {v.createdByName ? (
              <span className="t-by">
                <Avatar name={v.createdByName} src={v.createdByAvatarUrl} size="xs" decorative />
                {v.createdByName}
              </span>
            ) : null}
            <span className="t-sub">{when(v.createdAt)}</span>
          </span>
        ),
      },
    ];
    return all.filter((c): c is Column<VideoWithPublishState> => c !== null);
  }, [inProject, onOpen]);
  return <Table className="media" caption="Videos" rows={videos} columns={columns} rowKey={(v) => v.id} onRowClick={(v) => onOpen(v.id)} />;
}
