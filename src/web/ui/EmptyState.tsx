// What a list shows when it has nothing: what the thing is and the next step (DESIGN.md).
import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: ReactNode;
  children?: ReactNode;
  /** The next step: usually one Button or LinkButton. */
  action?: ReactNode;
  /** Less padding, for inside a card or a tab. */
  compact?: boolean;
}

export function EmptyState({ title, children, action, compact }: EmptyStateProps) {
  return (
    <div className={`empty${compact ? " compact" : ""}`}>
      <p className="h3">{title}</p>
      {children ? <div className="empty-text">{children}</div> : null}
      {action}
    </div>
  );
}
