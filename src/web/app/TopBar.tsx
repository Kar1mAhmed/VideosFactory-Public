// The phone's top bar: the name (home) and your photo (Your account).
import { Link } from "react-router-dom";
import { AppIcon, Avatar } from "../ui";
import { useAuth } from "../features/auth";

export function TopBar() {
  const { user } = useAuth();
  return (
    <header className="topbar">
      <Link to="/projects" className="brand">
        <AppIcon size="sm" />
        VideosFactory
      </Link>
      <Link to="/account" className="topbar-account" aria-label="Your account">
        <Avatar name={user.name} src={user.avatarUrl} decorative />
      </Link>
    </header>
  );
}
