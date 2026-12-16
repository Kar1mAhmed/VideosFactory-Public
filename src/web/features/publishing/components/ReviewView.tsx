// "To review": videos waiting for a person, with their platform checks in one line.
import type { VideoWithPublishState } from "../../../../../shared/contracts/media";
import { when } from "../../../lib/format";
import { Avatar, Button, EmptyState, LinkButton, Table, type Column } from "../../../ui";
import { CheckSummary } from "./CheckSummary";
import { VideoTitleCell } from "./VideoTitleCell";

export interface ReviewViewProps {
  videos: VideoWithPublishState[];
  /** A platform or channel is chosen: say that it does not apply here. */
  scoped: boolean;
  onOpen: (video: VideoWithPublishState) => void;
}

export function ReviewView({ videos, scoped, onOpen }: ReviewViewProps) {
  if (!videos.length)
    return (
      <EmptyState
        title="Nothing to review"
        action={
          <LinkButton variant="ghost" to="/videos">
            See all videos
          </LinkButton>
        }
      >
        When Claude finishes a video it arrives here. Approve it to send it to channels.
      </EmptyState>
    );
  const columns: Column<VideoWithPublishState>[] = [
    { id: "video", header: "Video", main: true, cell: (v) => <VideoTitleCell video={v} onOpen={onOpen} />, sortValue: (v) => v.title },
    { id: "checks", header: "Platform checks", className: "pub-col-checks", cell: (v) => <CheckSummary videoId={v.id} /> },
    {
      id: "made",
      header: "Made",
      className: "pub-col-made",
      sortValue: (v) => v.createdAt,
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
    {
      id: "act",
      header: <span className="sr">Actions</span>,
      label: "",
      className: "pub-col-act",
      cell: (v) => (
        <Button size="sm" onClick={() => onOpen(v)}>
          Review
        </Button>
      ),
    },
  ];
  return (
    <>
      {scoped ? <p className="small muted">Videos in review are not on any platform yet, so only the project filter applies here.</p> : null}
      <Table className="pub-grid" caption="Videos waiting for review" rows={videos} columns={columns} rowKey={(v) => v.id} onRowClick={onOpen} />
    </>
  );
}
