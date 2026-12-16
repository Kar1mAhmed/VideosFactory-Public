// The sidebar from 861 px: the brand on top, the grouped links (they scroll on their own on a short
// window, keeping the current page's link in view), the account card at the bottom.
import { Fragment, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { AppIcon, Avatar } from "../ui";
import { useAuth } from "../features/auth";
import { useMyOpenTasks } from "../features/tasks";
import { inProjects, navFor } from "./nav";
import { NavGroup } from "./NavGroup";
import { NavItem } from "./NavItem";
import { preloadPath } from "./pages";

export function Sidebar() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const myTasks = useMyOpenTasks();
  const linksRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    linksRef.current?.querySelector(".nav-link.active")?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  return (
    <nav className="side" aria-label="Main">
      <Link to="/projects" className="brand">
        <AppIcon />
        <span>
          Videos
          <br />
          Factory
        </span>
      </Link>
      <div className="side-links" ref={linksRef}>
        {navFor(user.kind === "creator", user.claudeAccess).map((g, i) =>
          g.collapsible && g.group ? (
            <NavGroup key={g.group} group={g.group} links={g.links} pathname={pathname} />
          ) : (
            <Fragment key={g.group ?? i}>
              {g.group ? <span className="nav-group">{g.group}</span> : null}
              {g.links.map((n) => (
                <NavItem key={n.to} link={n} forceActive={n.to === "/projects" && inProjects(pathname)} count={n.to === "/tasks" ? myTasks : undefined} />
              ))}
            </Fragment>
          ),
        )}
      </div>
      <Link to="/account" className="side-user" onMouseEnter={() => preloadPath("/account")} onFocus={() => preloadPath("/account")}>
        <Avatar name={user.name} src={user.avatarUrl} decorative />
        <span className="side-user-text">
          <span className="side-user-name">{user.name}</span>
          <span className="small muted">{user.kind === "creator" ? "Creator" : user.role === "admin" ? "Admin" : "Member"}</span>
        </span>
      </Link>
    </nav>
  );
}
