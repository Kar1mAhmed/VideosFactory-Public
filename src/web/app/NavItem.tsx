// One sidebar link. Its page's code starts loading on hover, focus or touch (app/preload.ts, for
// every in-app link), so the click is instant.
import { NavLink } from "react-router-dom";
import type { NavLinkItem } from "./nav";

export interface NavItemProps {
  link: NavLinkItem;
  /** Forces the active look (Projects is active on every /projects page). */
  forceActive?: boolean;
  className?: (active: boolean) => string;
  /** A small number after the label (open tasks assigned to you); hidden at 0. */
  count?: number;
}

const sideClass = (active: boolean) => `nav-link${active ? " active" : ""}`;

export function NavItem({ link, forceActive, className = sideClass, count }: NavItemProps) {
  return (
    <NavLink to={link.to} end={link.end} className={({ isActive }) => className(isActive || !!forceActive)}>
      {link.label}
      {count ? (
        <span className="nav-count" aria-label={`${count} open`}>
          {count > 99 ? "99+" : count}
        </span>
      ) : null}
    </NavLink>
  );
}
