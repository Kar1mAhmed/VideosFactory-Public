// Grey blocks shaped like the content that is coming, shown on a first visit instead of a spinner,
// so the page does not jump when the data lands. SkeletonText, SkeletonRows and SkeletonGrid are
// the shaped sets built from it; each set announces itself once as "Loading".
import type { CSSProperties } from "react";

export interface SkeletonProps {
  width?: number | string;
  height?: number | string;
  radius?: number | string;
  className?: string;
}

/** One block. Size it to the thing it stands for. */
export function Skeleton({ width = "100%", height = 14, radius, className }: SkeletonProps) {
  const style: CSSProperties = { width, height, borderRadius: radius };
  return <span className={`skeleton${className ? ` ${className}` : ""}`} style={style} aria-hidden="true" />;
}
