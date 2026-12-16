// The phone navigation: the floating bar at the bottom. Projects, Ideas, Tasks and Videos (the
// sidebar's first group), then Menu, which opens a sheet with every other page (PhoneMenu.tsx).
// Tasks carries the count of your open tasks, as in the sidebar. A creator gets their own short bar.
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Icon } from "../ui";
import { useMyOpenTasks } from "../features/tasks";
import { useAuth } from "../features/auth";
import { inMenu, inProjects, phoneTabsFor } from "./nav";
import { PhoneMenuSheet } from "./PhoneMenu";

export function BottomNav() {
  const { pathname } = useLocation();
  const myTasks = useMyOpenTasks();
  const creator = useAuth().user.kind === "creator";
  const [menuOpen, setMenuOpen] = useState(false);
  // A page change (the back button, a link on the page) closes the menu.
  useEffect(() => setMenuOpen(false), [pathname]);
  const menuActive = menuOpen || inMenu(pathname);
  return (
    <>
      <nav className="bottom-nav" aria-label="Main">
        {phoneTabsFor(creator).map((n) => {
          const count = n.to === "/tasks" ? myTasks : 0;
          return (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => `bottom-tab${!menuOpen && (isActive || (n.to === "/projects" && inProjects(pathname))) ? " active" : ""}`}
            >
              <span className="bottom-tab-icon">
                <Icon name={n.icon} size={20} strokeWidth={2.1} />
                {count ? (
                  <span className="nav-count" aria-label={`${count} open`}>
                    {count > 99 ? "99+" : count}
                  </span>
                ) : null}
              </span>
              <span className="bottom-tab-label">{n.label}</span>
            </NavLink>
          );
        })}
        <button
          type="button"
          className={`bottom-tab${menuActive ? " active" : ""}`}
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span className="bottom-tab-icon">
            <Icon name="grid" size={20} strokeWidth={2.1} />
          </span>
          <span className="bottom-tab-label">Menu</span>
        </button>
      </nav>
      {menuOpen ? <PhoneMenuSheet onClose={() => setMenuOpen(false)} /> : null}
    </>
  );
}
