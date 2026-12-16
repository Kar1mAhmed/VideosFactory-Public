// Every filtered video in one table: rank, poster, title with where it was posted, then the number
// columns the person chose (Columns menu). Sortable headers (sort in the URL), 25 rows at a time.
import { useMemo, useState, type ReactNode } from "react";
import type { StatsRowView } from "../../../../../shared/contracts/analytics";
import { plural } from "../../../lib/format";
import { Card, Menu, ShowMore, Table, type Column, type SortState } from "../../../ui";
import { COLUMNS, sortStats, type ColumnId, type RowContext, type StatColumn } from "../columns";
import { VideoCell } from "./VideoCell";

export interface VideosCardProps {
  rows: StatsRowView[];
  filtered: boolean;
  visible: StatColumn[];
  chosen: ColumnId[];
  onToggleColumn: (id: ColumnId) => void;
  onResetColumns: () => void;
  contextOf: (r: StatsRowView) => RowContext;
  range: number;
  sort: SortState;
  onSort: (sort: SortState) => void;
  /** Changes with the filters and the order: the list starts again at its first page. */
  resetKey: string;
  /** Export CSV, next to Columns. */
  exportButton: ReactNode;
}

const PAGE = 25;

export function VideosCard({
  rows,
  resetKey,
  filtered,
  visible,
  chosen,
  onToggleColumn,
  onResetColumns,
  contextOf,
  range,
  sort,
  onSort,
  exportButton,
}: VideosCardProps) {
  // How many rows show: back to the first page when the filters or the order change, not when the same
  // list is read again (the 10-minute auto read).
  const [paging, setPaging] = useState({ key: resetKey, count: PAGE });
  const shown = paging.key === resetKey ? paging.count : PAGE;
  const setShown = (count: number) => setPaging({ key: resetKey, count });

  const numbers = useMemo<Column<StatsRowView>[]>(
    () =>
      visible.map((c) => ({
        id: c.id,
        header: c.id === "trend" ? `${c.label} · ${range}d` : c.label,
        label: c.label,
        hint: c.hint,
        numeric: true,
        sortValue: c.value ? (r: StatsRowView) => c.value?.(r, contextOf(r)) : undefined,
        cell: (r: StatsRowView) => c.render(r, contextOf(r)),
      })),
    [visible, contextOf, range],
  );
  const sorted = useMemo(() => sortStats(rows, sort, contextOf), [rows, sort, contextOf]);
  const columns = useMemo<Column<StatsRowView>[]>(() => {
    const rank = new Map(sorted.map((r, i) => [r.publicationId, i + 1]));
    return [
      { id: "rank", header: "#", numeric: true, className: "an-rank", cell: (r) => <span className="muted">{rank.get(r.publicationId)}</span> },
      {
        id: "poster",
        header: <span className="sr">Poster</span>,
        className: "an-poster-col",
        cell: (r) =>
          r.hasPoster ? <img className="an-poster" src={`/api/videos/${r.videoId}/poster`} alt="" loading="lazy" /> : <span className="an-poster" />,
      },
      { id: "video", header: "Video", main: true, cell: (r) => <VideoCell row={r} /> },
      ...numbers,
    ];
  }, [sorted, numbers]);

  return (
    <Card
      as="section"
      variant="outline"
      className="an-card an-videos"
      title={
        <div>
          <h2 className="h3">Videos</h2>
          <p className="small muted">
            {plural(rows.length, "video")}
            {filtered ? " match the filters" : ""}. Click a column to sort.
          </p>
        </div>
      }
      actions={
        <>
          {exportButton}
          <Menu
            label="Columns"
            items={[
              ...COLUMNS.map((c) => ({ label: c.label, checked: chosen.includes(c.id), keepOpen: true, onSelect: () => onToggleColumn(c.id) })),
              { label: "Reset columns", onSelect: onResetColumns },
            ]}
          />
        </>
      }
    >
      <div className="an-table-wrap">
        <Table
          caption="Published videos and their numbers"
          className="an-table"
          rows={sorted.slice(0, shown)}
          columns={columns}
          rowKey={(r) => r.publicationId}
          sort={sort}
          // A new column starts with the highest numbers first; a second click flips it.
          onSortChange={(next) => onSort(next.id === sort.id ? next : { id: next.id, dir: "desc" })}
        />
      </div>
      <ShowMore
        shown={Math.min(shown, sorted.length)}
        total={sorted.length}
        step={PAGE}
        onMore={() => setShown(shown + PAGE)}
        onAll={() => setShown(sorted.length)}
      />
    </Card>
  );
}
