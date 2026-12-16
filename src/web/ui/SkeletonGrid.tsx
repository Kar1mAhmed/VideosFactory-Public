// A grid of cards still loading: a picture and two lines each (ui/Skeleton.tsx).
import { Skeleton } from "./Skeleton";

export interface SkeletonGridProps {
  count?: number;
  /** Width of a card, the grid's min column (default 200). */
  minWidth?: number;
  /** Width / height of the picture (default 4 / 5). */
  aspect?: string;
}

export function SkeletonGrid({ count = 8, minWidth = 200, aspect = "4 / 5" }: SkeletonGridProps) {
  return (
    <div className="skeleton-grid" role="status" aria-label="Loading" style={{ "--skeleton-min": `${minWidth}px` }}>
      {Array.from({ length: count }, (_, i) => (
        <div className="skeleton-card" key={i}>
          <span className="skeleton skeleton-picture" style={{ "--aspect": aspect }} aria-hidden="true" />
          <Skeleton width="70%" height={13} />
          <Skeleton width="45%" height={11} />
        </div>
      ))}
    </div>
  );
}
