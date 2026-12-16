// Renders a query's states: a skeleton while there is nothing yet, the error with Try again, or the
// data. Data already on screen stays while it refreshes (no flash back to the skeleton); when that
// refresh fails, a line above the data says so.
//
//   const sounds = useQuery("/sounds", listSounds);
//   <QueryState query={sounds} skeleton={<SkeletonRows thumb />} isEmpty={(d) => !d.length} empty={<EmptyState ... />}>
//     {(list) => <SoundsTable rows={list} />}
//   </QueryState>
import type { ReactNode } from "react";
import { Button } from "./Button";
import { SkeletonRows } from "./SkeletonRows";

export interface QueryLike<T> {
  data: T | null | undefined;
  error: string | null;
  reload: () => void | Promise<void>;
}

export interface QueryStateProps<T> {
  query: QueryLike<T>;
  children: (data: T) => ReactNode;
  /** What to show while loading. Default: six skeleton rows. */
  skeleton?: ReactNode;
  /** When true for the data, `empty` is shown instead of children. */
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
}

export function QueryState<T>({ query, children, skeleton, isEmpty, empty }: QueryStateProps<T>) {
  const { data, error, reload } = query;
  if (data === undefined || data === null) {
    if (error)
      return (
        <div className="empty" role="alert">
          <p className="h3">{error}</p>
          <Button variant="ghost" size="sm" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      );
    return <>{skeleton ?? <SkeletonRows />}</>;
  }
  const body = isEmpty?.(data) && empty !== undefined ? empty : children(data);
  if (!error) return <>{body}</>;
  // A refresh failed: what was loaded before stays on screen, and the person is told it may be old.
  return (
    <>
      <div className="notice danger row between" role="alert">
        <span>Could not refresh: {error} This is what was loaded before.</span>
        <Button variant="ghost" size="sm" onClick={() => void reload()}>
          Try again
        </Button>
      </div>
      {body}
    </>
  );
}
