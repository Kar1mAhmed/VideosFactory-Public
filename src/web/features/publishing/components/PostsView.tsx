// The per-platform grid for Not posted yet, Scheduled, Failed and Live: one column per platform
// in the scope, the row's action on the right, and the key under it.
import { PLATFORMS } from "../../../../../shared/domain/platforms";
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { plural } from "../../../lib/format";
import { Button, EmptyState, Table, type Column } from "../../../ui";
import type { Scope } from "../hooks";
import { PLATFORM_LABELS } from "../labels";
import { scopedPlatforms, type VideoView } from "../scope";
import { PlatformCell } from "./PlatformCell";
import { PlatformLegend } from "./PlatformLegend";
import { VideoTitleCell } from "./VideoTitleCell";

export interface PostsViewProps {
  view: Exclude<VideoView, "review">;
  videos: VideoWithPublishState[];
  scope: Scope;
  onOpen: (video: VideoWithPublishState) => void;
  onSend: (video: VideoWithPublishState) => void;
  empty: string;
}

export function PostsView({ view, videos, scope, onOpen, onSend, empty }: PostsViewProps) {
  if (!videos.length) return <EmptyState title={empty} />;
  const platforms = scope.platform ? [scope.platform] : PLATFORMS;
  const columns: Column<VideoWithPublishState>[] = [
    { id: "video", header: "Video", main: true, cell: (v) => <VideoTitleCell video={v} onOpen={onOpen} />, sortValue: (v) => v.title },
    ...platforms.map((p): Column<VideoWithPublishState> => ({
      id: p,
      header: PLATFORM_LABELS[p],
      className: "pub-col-platform",
      cell: (v) => {
        const state = scopedPlatforms(v, scope).find((x) => x.platform === p);
        return state ? <PlatformCell p={state} /> : null;
      },
    })),
    {
      id: "act",
      header: <span className="sr">Actions</span>,
      label: "",
      className: "pub-col-act",
      cell: (v) =>
        view === "ready" || view === "failed" ? (
          <Button size="sm" disabled={!v.hasFile} title={v.hasFile ? undefined : "The video file is not uploaded"} onClick={() => onSend(v)}>
            {view === "failed" ? "Send again" : "Send"}
          </Button>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => onOpen(v)}>
            Details
          </Button>
        ),
    },
  ];
  return (
    <>
      <Table
        className={`pub-grid${platforms.length === 1 ? " one" : ""}`}
        caption="Where each video is posted"
        rows={videos}
        columns={columns}
        rowKey={(v) => v.id}
        onRowClick={onOpen}
      />
      <div className="pub-grid-foot">
        <p className="small muted">{plural(videos.length, "video")}. Click a row for its channels, links and actions.</p>
        <PlatformLegend />
      </div>
    </>
  );
}
