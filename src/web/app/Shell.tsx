// The signed-in frame: sidebar (or phone bars) and the main sheet. Pages render inside a Suspense
// and an error boundary that live in the sheet, so the sidebar never unmounts: while a page's code
// loads the old page stays (route changes are transitions, main.tsx) and a thin bar shows at the top.
import { Suspense, useEffect, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { SkeletonText } from "../ui";
import { BottomNav } from "./BottomNav";
import { installLinkPreload, preloadPagesWhenIdle } from "./preload";
import { TopBar } from "./TopBar";
import { RouteBoundary } from "./RouteBoundary";
import { RouteProgress } from "./RouteProgress";
import { ScrollRestoration } from "./ScrollRestoration";
import { Sidebar } from "./Sidebar";

export interface ShellProps {
  children: ReactNode;
}

function RouteFallback() {
  return (
    <div className="page route-fallback">
      <SkeletonText lines={4} />
    </div>
  );
}

export function Shell({ children }: ShellProps) {
  const { pathname } = useLocation();
  // Page code loads ahead of the click: on a link's hover, focus or touch, and in idle time.
  useEffect(() => {
    const removeLinks = installLinkPreload();
    const stopIdle = preloadPagesWhenIdle();
    return () => {
      removeLinks();
      stopIdle();
    };
  }, []);
  return (
    <div className="shell">
      <RouteProgress />
      <ScrollRestoration />
      <TopBar />
      <Sidebar />
      <main className="main">
        {/* Not keyed: a new Suspense boundary would show its fallback instead of keeping the old page. */}
        <RouteBoundary resetKey={pathname}>
          <Suspense fallback={<RouteFallback />}>{children}</Suspense>
        </RouteBoundary>
      </main>
      <BottomNav />
    </div>
  );
}
