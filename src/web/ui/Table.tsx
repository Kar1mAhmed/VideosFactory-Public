// A data table for anything that can grow into the hundreds: one line per row, sticky header,
// sortable columns, and below 760 px of column width each row becomes a small labelled card
// (DESIGN.md "Table"). Put the row's main link in the `main` column so the row is reachable by
// keyboard; `onRowClick` is a mouse shortcut on top of it.
import { useMemo, useState, type ReactNode } from "react";

export type SortDir = "asc" | "desc";
export interface SortState {
  id: string;
  dir: SortDir;
}

export interface Column<T> {
  id: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Makes the column sortable by this value. Nulls sort last. */
  sortValue?: (row: T) => string | number | null | undefined;
  /** The wide first column: wraps, takes the free width, and spans the card in narrow layout. */
  main?: boolean;
  /** Right-aligned tabular numbers. */
  numeric?: boolean;
  /** Label in the narrow card layout (default: the header when it is text). */
  label?: string;
  /** Classes on the th and td (a fixed width, a hide-when-narrow rule from a feature's CSS). */
  className?: string;
  /** Tooltip on the header. */
  hint?: string;
}

export interface TableProps<T> {
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  /** The table's accessible name. */
  caption: string;
  /** Controlled sort. Leave out to let the table keep its own, starting from `defaultSort`. */
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  defaultSort?: SortState;
  onRowClick?: (row: T) => void;
  /** Shown in place of the body when there are no rows. */
  empty?: ReactNode;
  /** Extra class on the table (a feature's column widths: "sounds", "media"). */
  className?: string;
}

const compare = (a: string | number | null | undefined, b: string | number | null | undefined) => {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
};

function sortRows<T>(rows: T[], columns: Column<T>[], sort: SortState | null | undefined): T[] {
  const col = sort ? columns.find((c) => c.id === sort.id) : undefined;
  if (!sort || !col?.sortValue) return rows;
  const value = col.sortValue;
  const sorted = [...rows].sort((x, y) => {
    const vx = value(x);
    const vy = value(y);
    if (vx == null || vy == null) return compare(vx, vy); // nulls last in both directions
    return sort.dir === "asc" ? compare(vx, vy) : compare(vy, vx);
  });
  return sorted;
}

export function Table<T>({ rows, columns, rowKey, caption, sort, onSortChange, defaultSort, onRowClick, empty, className }: TableProps<T>) {
  const [ownSort, setOwnSort] = useState<SortState | null>(defaultSort ?? null);
  const current = sort === undefined ? ownSort : sort;
  const sorted = useMemo(() => sortRows(rows, columns, current), [rows, columns, current]);

  const toggle = (id: string) => {
    const next: SortState = current?.id === id ? { id, dir: current.dir === "asc" ? "desc" : "asc" } : { id, dir: "asc" };
    if (sort === undefined) setOwnSort(next);
    onSortChange?.(next);
  };

  const cls = (c: Column<T>) => [c.main && "t-main", c.numeric && "num", c.className].filter(Boolean).join(" ") || undefined;
  const tableClass = ["table", !onRowClick && "static", className].filter(Boolean).join(" ");

  return (
    <table className={tableClass}>
      <caption className="sr">{caption}</caption>
      <thead>
        <tr>
          {columns.map((c) => {
            const on = current?.id === c.id;
            return (
              <th key={c.id} className={cls(c)} title={c.hint} scope="col" aria-sort={on ? (current.dir === "asc" ? "ascending" : "descending") : undefined}>
                {c.sortValue ? (
                  <button type="button" className={`table-sort${on ? " on" : ""}`} aria-description={on ? undefined : "sortable"} onClick={() => toggle(c.id)}>
                    {c.header}
                    <span className="table-sort-mark" aria-hidden="true">
                      {on ? (current.dir === "asc" ? "▲" : "▼") : "↕"}
                    </span>
                  </button>
                ) : (
                  c.header
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {sorted.length === 0 && empty ? (
          <tr>
            <td className="table-empty" colSpan={columns.length}>
              {empty}
            </td>
          </tr>
        ) : (
          sorted.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={
                onRowClick
                  ? (e) => {
                      // A link or control inside the row does its own thing.
                      if (e.target instanceof Element && e.target.closest("a, button, input, select, textarea, label, audio, video")) return;
                      onRowClick(row);
                    }
                  : undefined
              }
            >
              {columns.map((c) => (
                <td key={c.id} className={cls(c)} data-label={c.main ? undefined : (c.label ?? (typeof c.header === "string" ? c.header : undefined))}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))
        )}
      </tbody>
    </table>
  );
}
