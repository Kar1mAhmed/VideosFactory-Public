// One row of a List: a link (`to`), a button (`onClick`) or plain, with an optional start (avatar,
// thumbnail) and one visible action or fact at the end.
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export interface ListRowProps {
  /** The main text (bold). */
  title: ReactNode;
  /** A muted line under it. */
  sub?: ReactNode;
  /** Before the text: an avatar, a thumbnail, a play button. */
  start?: ReactNode;
  /** After the text: one action, a chip, a date. */
  end?: ReactNode;
  to?: string;
  onClick?: () => void;
  className?: string;
}

export function ListRow({ title, sub, start, end, to, onClick, className }: ListRowProps) {
  const body = (
    <>
      {start}
      <span className="grow">
        <strong>{title}</strong>
        {sub ? <span className="small muted list-row-sub">{sub}</span> : null}
      </span>
      {end}
    </>
  );
  const cls = `list-row${className ? ` ${className}` : ""}`;
  // A link row stays a link: the list item is a wrapper, so the role does not replace "link".
  if (to)
    return (
      <div role="listitem">
        <Link to={to} className={cls}>
          {body}
        </Link>
      </div>
    );
  if (onClick)
    return (
      <div role="listitem">
        <button type="button" className={cls} onClick={onClick}>
          {body}
        </button>
      </div>
    );
  return (
    <div className={cls} role="listitem">
      {body}
    </div>
  );
}
