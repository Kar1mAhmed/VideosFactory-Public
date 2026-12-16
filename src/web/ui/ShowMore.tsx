// "Show more" paging for a long list that is already loaded: render the first page, add a page per click.
import { Button } from "./Button";

export interface ShowMoreProps {
  shown: number;
  total: number;
  onMore: () => void;
  /** How many one click adds (for the label). */
  step?: number;
  /** Optional: show everything at once. */
  onAll?: () => void;
}

export function ShowMore({ shown, total, onMore, step = 50, onAll }: ShowMoreProps) {
  if (shown >= total) return null;
  const next = Math.min(step, total - shown);
  return (
    <div className="show-more">
      <span className="small muted">
        Showing {shown} of {total}
      </span>
      <Button variant="ghost" size="sm" onClick={onMore}>
        Show {next} more
      </Button>
      {onAll ? (
        <Button variant="soft" size="sm" onClick={onAll}>
          Show all
        </Button>
      ) : null}
    </div>
  );
}
