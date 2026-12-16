// Page numbers for a list the server pages. For a list loaded whole, prefer ShowMore.
import { Button } from "./Button";

export interface PaginationProps {
  /** 1-based. */
  page: number;
  pages: number;
  onChange: (page: number) => void;
  label?: string;
}

export function Pagination({ page, pages, onChange, label = "Pages" }: PaginationProps) {
  if (pages <= 1) return null;
  const around = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  return (
    <nav className="pagination" aria-label={label}>
      <Button variant="ghost" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </Button>
      {around.map((p, i) => (
        <span key={p} className="row">
          {i > 0 && p - around[i - 1] > 1 ? <span className="muted">…</span> : null}
          <Button
            variant={p === page ? "primary" : "ghost"}
            size="sm"
            className="pagination-page"
            aria-current={p === page ? "page" : undefined}
            onClick={() => onChange(p)}
          >
            {p}
          </Button>
        </span>
      ))}
      <Button variant="ghost" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </Button>
    </nav>
  );
}
