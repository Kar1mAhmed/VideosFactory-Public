// The row above a long list: search first, then filters; `end` holds sort or view controls on the right.
import type { ReactNode } from "react";

export interface ToolbarProps {
  children: ReactNode;
  end?: ReactNode;
  className?: string;
}

export function Toolbar({ children, end, className }: ToolbarProps) {
  return (
    <div className={`toolbar${className ? ` ${className}` : ""}`}>
      {children}
      {end ? <div className="toolbar-end">{end}</div> : null}
    </div>
  );
}
