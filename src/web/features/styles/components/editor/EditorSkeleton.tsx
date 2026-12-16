// The style editor before its first load, in the editor's own three-part layout: menu, a form, and
// the 9:16 preview with the save box.
import { Skeleton, SkeletonText } from "../../../../ui";

export function EditorSkeleton() {
  return (
    <div className="editor" role="status" aria-label="Loading the style">
      <div className="editor-nav">
        {Array.from({ length: 7 }, (_, i) => (
          <Skeleton key={i} height={30} width={`${60 + ((i * 13) % 35)}%`} />
        ))}
      </div>
      <div className="editor-main">
        <Skeleton height={26} width="30%" />
        <SkeletonText lines={4} />
        <Skeleton height={42} />
        <Skeleton height={42} />
      </div>
      <div className="editor-side">
        <div className="preview-frame">
          <span className="skeleton editor-skeleton-frame" aria-hidden="true" />
        </div>
        <Skeleton height={120} radius="var(--r-lg)" />
      </div>
    </div>
  );
}
