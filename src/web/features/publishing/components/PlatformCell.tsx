// A platform's state in a cell of the publishing grid: the state, then one line of detail.
import { friendlyPublishError } from "../../../../../shared/domain/publish-errors";
import type { PlatformPublish } from "../../../../../shared/domain/publishing";
import { statNumber, teamTime } from "../../../lib/format";
import { PLATFORM_LABELS, STATE_LABEL, STATE_MARK, liveUrl, nextScheduled, platformLine } from "../labels";

export interface PlatformCellProps {
  p: PlatformPublish;
}

function detail(p: PlatformPublish): string {
  const live = p.channels.filter((c) => c.state === "posted");
  const views = live.reduce((n, c) => n + (c.views ?? 0), 0);
  switch (p.state) {
    case "posted":
      return [live.length > 1 ? `${live.length} channels` : live[0]?.accountName, views ? `${statNumber(views)} views` : ""].filter(Boolean).join(" · ");
    case "scheduled": {
      const next = nextScheduled(p);
      return next && Date.parse(next) > Date.now() ? teamTime(next, false) : "within 5 min";
    }
    case "failed": {
      // The plain sentence; the platform's own message is in the video's Platforms tab.
      const raw = p.channels.find((c) => c.state === "failed")?.error;
      return raw ? friendlyPublishError(raw, p.platform).message : "";
    }
    case "none":
      return p.channels.length ? "" : "No channel";
    default:
      return "";
  }
}

export function PlatformCell({ p }: PlatformCellProps) {
  const url = liveUrl(p);
  const sub = detail(p);
  return (
    <span className="pcell" title={`${PLATFORM_LABELS[p.platform]}: ${platformLine(p)}`}>
      <span className={`pstate s-${p.state}`}>
        {STATE_MARK[p.state] ? <span aria-hidden="true">{STATE_MARK[p.state]}</span> : null}
        {STATE_LABEL[p.state]}
      </span>
      {sub ? (
        <span className="pcell-sub">
          {url ? (
            <a href={url} target="_blank" rel="noreferrer">
              {sub} ↗
            </a>
          ) : (
            sub
          )}
        </span>
      ) : null}
    </span>
  );
}
