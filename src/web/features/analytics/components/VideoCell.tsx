// The Video column: the title (a link to the post) and where it was posted.
import { Link } from "react-router-dom";
import type { StatsRowView } from "../../../../../shared/contracts/analytics";
import { when } from "../../../lib/format";
import { Chip } from "../../../ui";
import { platformLabel } from "../stats";

export interface VideoCellProps {
  row: StatsRowView;
}

export function VideoCell({ row: r }: VideoCellProps) {
  return (
    <>
      <span className="t-name" dir="auto">
        {r.url ? (
          <a href={r.url} target="_blank" rel="noreferrer">
            {r.title}
          </a>
        ) : (
          r.title
        )}
      </span>
      <span className="an-meta">
        <span className="an-plat">{platformLabel(r.platform)}</span>
        <Link to={`/projects/${r.projectId}/videos`} dir="auto">
          {r.projectName}
        </Link>
        {r.accountName ? <span dir="auto">{r.accountName}</span> : null}
        {r.postedAt ? <span>{when(r.postedAt)}</span> : null}
        {r.privacy !== "public" ? <Chip tone="line">{r.privacy}</Chip> : null}
        {r.missingSince ? (
          <Chip
            tone="warn"
            title={`YouTube has not returned this video since ${when(r.missingSince)}: it was deleted or made private. Its last numbers are kept.`}
          >
            Not on YouTube
          </Chip>
        ) : null}
      </span>
    </>
  );
}
