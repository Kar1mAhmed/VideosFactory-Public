// A bordered list of rows: people, tokens, versions. A row is a link (`to`), a button (`onClick`)
// or plain; `end` holds its one visible action or a fact on the right.
import type { ReactNode } from "react";

export interface ListProps {
  children: ReactNode;
  /** The list's accessible name, when the heading above does not give it. */
  label?: string;
  className?: string;
}

export function List({ children, label, className }: ListProps) {
  return (
    <div className={`list${className ? ` ${className}` : ""}`} role="list" aria-label={label}>
      {children}
    </div>
  );
}
