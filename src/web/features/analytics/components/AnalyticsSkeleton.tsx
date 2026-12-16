// The page's shape while the first report loads: the KPI row, the chart, the table.
import { Skeleton, SkeletonRows } from "../../../ui";

export function AnalyticsSkeleton() {
  return (
    <div className="stack" role="status" aria-label="Loading">
      <div className="an-kpis">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} height={96} radius="var(--r-lg)" />
        ))}
      </div>
      <Skeleton height={300} radius="var(--r-lg)" />
      <SkeletonRows rows={6} thumb />
    </div>
  );
}
