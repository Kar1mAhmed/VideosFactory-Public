// One idea on the board: its cover (or where it is from), number and title, status, and who added
// it. The idea's page starts loading when the card is hovered or focused.
import { Link } from "react-router-dom";
import type { IdeaView } from "../../../../../shared/contracts/ideas";
import { plural, when } from "../../../lib/format";
import { prefetchQuery } from "../../../lib/query";
import { Chip } from "../../../ui";
import { getIdea, ideaImageUrl, ideaKey } from "../api";
import { PLATFORM_NAMES, STATUS_WORDS } from "../labels";

export interface IdeaCardProps {
  idea: IdeaView;
}

export function IdeaCard({ idea: i }: IdeaCardProps) {
  const prefetch = () => prefetchQuery(ideaKey(i.number), () => getIdea(i.number));
  return (
    <Link to={`/ideas/${i.number}`} className="idea-card" onMouseEnter={prefetch} onFocus={prefetch}>
      <span className="idea-card-thumb">
        {i.coverId ? (
          <img src={ideaImageUrl(i.coverId)} alt="" loading="lazy" />
        ) : (
          <span className="small muted">{PLATFORM_NAMES[i.platform] ?? "No picture"}</span>
        )}
      </span>
      <span className="idea-card-meta">
        <span className="idea-card-title">
          <span className="muted">#{i.number}</span> {i.title}
        </span>
        <span className="row idea-card-chips">
          <Chip tone={STATUS_WORDS[i.status].chip}>{i.status === "in_progress" && i.assigneeName ? i.assigneeName : STATUS_WORDS[i.status].label}</Chip>
          {i.platform ? <Chip tone="soft">{PLATFORM_NAMES[i.platform] ?? i.platform}</Chip> : null}
          {i.noteCount ? <Chip tone="soft">{plural(i.noteCount, "note")}</Chip> : null}
        </span>
        <span className="small muted">
          Added {when(i.createdAt)}
          {i.createdByName ? ` by ${i.createdByName}` : ""}
        </span>
      </span>
    </Link>
  );
}
