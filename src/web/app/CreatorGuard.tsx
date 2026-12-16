// A creator sees a smaller dashboard: only their projects, videos and styles, the library they may
// use, their Claude tokens (once an admin turned Claude on for them) and their account (nav.ts, CREATOR_PAGES). Any other page takes them to
// their projects. The Worker refuses the rest anyway (features/creators); this keeps them off pages
// that would only show errors.
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../features/auth";
import { isCreatorPage } from "./nav";

export function CreatorGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  if (user.kind === "creator" && !isCreatorPage(pathname, user.claudeAccess)) return <Navigate to="/projects" replace />;
  return <>{children}</>;
}
