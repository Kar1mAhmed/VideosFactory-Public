// A flat colour block (skills, coming-soon parts, a project's colour). Tile colours carry no meaning.
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

export type TileColor = "lilac" | "mint" | "sun" | "coral" | "sky";

export interface TileProps {
  color: TileColor;
  children: ReactNode;
  /** Makes the tile a link (it lifts on hover). */
  to?: string;
  /** Makes the tile a button. */
  onClick?: () => void;
  className?: string;
}

export function Tile({ color, children, to, onClick, className }: TileProps) {
  const cls = ["tile", `bg-${color}`, className].filter(Boolean).join(" ");
  if (to)
    return (
      <Link to={to} className={cls}>
        {children}
      </Link>
    );
  if (onClick)
    return (
      <button type="button" className={cls} onClick={onClick}>
        {children}
      </button>
    );
  return <div className={cls}>{children}</div>;
}
