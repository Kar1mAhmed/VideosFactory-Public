// The projects list before its first load: rows with the real row's height, colour bar, three text
// lines, status and style frame, so nothing moves when the projects arrive.
import { Skeleton } from "../../../ui";

export interface ProjectsSkeletonProps {
  rows?: number;
}

export function ProjectsSkeleton({ rows = 6 }: ProjectsSkeletonProps) {
  return (
    <div className="projects-skeleton" role="status" aria-label="Loading projects">
      {Array.from({ length: rows }, (_, i) => (
        <div className="projects-skeleton-row" key={i}>
          <Skeleton width={10} height={34} radius={3} />
          <div className="projects-skeleton-main">
            <Skeleton width={`${40 + ((i * 17) % 30)}%`} height={14} />
            <Skeleton width={`${55 + ((i * 13) % 30)}%`} height={11} />
            <Skeleton width={90} height={10} />
          </div>
          <Skeleton className="projects-skeleton-wide" width={64} height={12} />
          <span className="projects-skeleton-wide projects-skeleton-style">
            <Skeleton width={22} height={39} radius={3} />
            <Skeleton width={80} height={12} />
          </span>
          <Skeleton className="projects-skeleton-wide" width={70} height={12} />
        </div>
      ))}
    </div>
  );
}
