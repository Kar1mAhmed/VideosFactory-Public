// A small turning ring: work in progress where a skeleton does not fit (a button, a short wait).
export interface SpinnerProps {
  size?: "sm" | "md" | "lg";
  /** Read by screen readers. Pass null when the spinner sits inside something that already says it (a busy button). */
  label?: string | null;
  className?: string;
}

export function Spinner({ size = "md", label = "Loading", className }: SpinnerProps) {
  const cls = `spinner${size === "md" ? "" : ` ${size}`}${className ? ` ${className}` : ""}`;
  return label === null ? <span className={cls} aria-hidden="true" /> : <span className={cls} role="status" aria-label={label} />;
}
