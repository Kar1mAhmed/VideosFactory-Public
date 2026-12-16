// The board under the page head: status tabs with counts, search and "Only mine", then the cards.
import { useMemo } from "react";
import { IDEA_STATUSES, type IdeaStatus, type IdeaView } from "../../../../../shared/contracts/ideas";
import { matchesQuery } from "../../../lib/format";
import { Button, Checkbox, EmptyState, SearchInput, Tabs, Toolbar } from "../../../ui";
import { STATUS_WORDS } from "../labels";
import { IdeaCard } from "./IdeaCard";

export interface IdeasBoardProps {
  ideas: IdeaView[];
  userId: string;
  status: IdeaStatus;
  onStatus: (status: IdeaStatus) => void;
  mine: boolean;
  onMine: (on: boolean) => void;
  query: string;
  onQuery: (query: string) => void;
  /** Clears the search and "Only mine" together. */
  onClear: () => void;
}

const searchText = (i: IdeaView) => `${i.title} ${i.description} ${i.tags.join(" ")} ${i.url} ${i.result}`;

export function IdeasBoard({ ideas, userId, status, onStatus, mine, onMine, query, onQuery, onClear }: IdeasBoardProps) {
  // Search and "Only mine" narrow every tab, so the counts say where the matches are.
  const matching = useMemo(() => ideas.filter((i) => (!mine || i.assigneeId === userId) && matchesQuery(searchText(i), query)), [ideas, mine, userId, query]);
  const shown = matching.filter((i) => i.status === status);
  const tabs = IDEA_STATUSES.map((s) => ({ id: s, label: STATUS_WORDS[s].label, count: matching.filter((i) => i.status === s).length }));
  const filtered = Boolean(query || mine);

  return (
    <>
      <Toolbar end={<Checkbox label="Only mine" checked={mine} onChange={onMine} />}>
        <SearchInput label="Search ideas" placeholder="Search title, description or tag" value={query} onChange={onQuery} />
      </Toolbar>
      <Tabs label="Status" items={tabs} value={status} onChange={onStatus} />
      {shown.length ? (
        <div className="idea-grid">
          {shown.map((i) => (
            <IdeaCard key={i.id} idea={i} />
          ))}
        </div>
      ) : (
        <EmptyState
          title={filtered ? "Nothing matches" : `No ${STATUS_WORDS[status].label.toLowerCase()} ideas`}
          action={
            filtered ? (
              <Button variant="ghost" size="sm" onClick={onClear}>
                Clear search and filters
              </Button>
            ) : null
          }
        />
      )}
    </>
  );
}
