// A list or table still loading: rows with a title, a sub line and a short value (ui/Skeleton.tsx).
import { Skeleton } from "./Skeleton";

export interface SkeletonRowsProps {
  rows?: number;
  /** Show a square thumbnail at the start of each row (media lists). */
  thumb?: boolean;
}

export function SkeletonRows({ rows = 6, thumb }: SkeletonRowsProps) {
  return (
    <div className="skeleton-rows" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div className="skeleton-row" key={i}>
          {thumb ? <Skeleton width={34} height={44} radius={4} /> : null}
          <div className="skeleton-lines">
            <Skeleton width={`${50 + ((i * 17) % 35)}%`} height={13} />
            <Skeleton width={`${30 + ((i * 11) % 25)}%`} height={11} />
          </div>
          <Skeleton width={70} height={12} />
        </div>
      ))}
    </div>
  );
}
