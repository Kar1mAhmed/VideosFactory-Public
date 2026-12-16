// A surface that groups related content. soft (default): filled grey, no border · outline: white with
// a quiet border (a card on a grey area, a chart). A surface is filled or outlined, never both.
import type { HTMLAttributes, ReactNode } from "react";

export interface CardProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  variant?: "soft" | "outline";
  /** No padding: for a list or table that runs to the edges. */
  flush?: boolean;
  /** A heading row: title on the left, controls on the right. */
  title?: ReactNode;
  actions?: ReactNode;
  as?: "div" | "section" | "form";
  children: ReactNode;
}

export function Card({ variant = "soft", flush, title, actions, as: Tag = "div", className, children, ...rest }: CardProps) {
  return (
    <Tag className={["card", variant === "outline" && "outline", flush && "flush", className].filter(Boolean).join(" ")} {...rest}>
      {title || actions ? (
        <div className="card-head">
          {typeof title === "string" ? <h2 className="h3">{title}</h2> : title}
          {actions ? <div className="row">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </Tag>
  );
}
