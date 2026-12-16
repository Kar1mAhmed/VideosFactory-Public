// The phone menu: your account on top, then every page the phone bar has no room for (Library,
// Workspace, Settings), as tiles in the sidebar's order. It is built from NAV, so a page added to
// the sidebar shows here too. Opened as a sheet from the bar's Menu tab, and shown as a page at /more.
import { Link, NavLink, useLocation } from "react-router-dom";
import { Avatar, Icon, Modal } from "../ui";
import { useAuth } from "../features/auth";
import { isUnder, menuGroupsFor } from "./nav";

export interface PhoneMenuProps {
  /** Called when a link is picked (the sheet closes). */
  onPick?: () => void;
}

export function PhoneMenu({ onPick }: PhoneMenuProps) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  return (
    <div className="phone-menu">
      <Link to="/account" className={`phone-menu-user${isUnder(pathname, "/account") ? " active" : ""}`} onClick={onPick}>
        <Avatar name={user.name} src={user.avatarUrl} size="lg" decorative />
        <span className="phone-menu-user-text">
          <span className="phone-menu-user-name">{user.name}</span>
          <span className="small muted">{user.kind === "creator" ? "Creator" : user.role === "admin" ? "Admin" : "Member"} · Your account</span>
        </span>
        <Icon name="chevronRight" size={16} />
      </Link>
      {menuGroupsFor(user.kind === "creator", user.claudeAccess).map((g) => (
        <section key={g.group} className="phone-menu-group" aria-label={g.group}>
          <h3 className="phone-menu-title">{g.group}</h3>
          <div className="phone-menu-grid">
            {g.links.map((l) => (
              <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `phone-menu-item${isActive ? " active" : ""}`} onClick={onPick}>
                <span className="phone-menu-icon">
                  <Icon name={l.icon} size={20} strokeWidth={2} />
                </span>
                <span className="phone-menu-label">{l.label}</span>
              </NavLink>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export interface PhoneMenuSheetProps {
  onClose: () => void;
}

/** The menu as a sheet that rises from the bottom of the screen. */
export function PhoneMenuSheet({ onClose }: PhoneMenuSheetProps) {
  return (
    <Modal title="Menu" onClose={onClose} placement="sheet">
      <PhoneMenu onPick={onClose} />
    </Modal>
  );
}
