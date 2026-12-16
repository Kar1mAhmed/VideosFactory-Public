// Loading page code before it is needed, so a click shows the page at once:
// - every in-app link starts loading its page's code when it is pointed at, focused or touched
//   (one listener on the document, using the route table in pages.ts), and
// - once the first page has painted, the rest of the pages load one by one while the browser is idle,
//   unless the person asked to save data or the connection is 2G.
import { allLazyModules } from "../lib/lazy";
import { preloadPath } from "./pages";

interface NetworkInformation {
  saveData?: boolean;
  effectiveType?: string;
}

/** True when loading code the person may never open would cost them. */
export function onSlowOrMeteredNetwork(): boolean {
  const connection = (navigator as Navigator & { connection?: NetworkInformation }).connection;
  return !!connection && (connection.saveData === true || /(^|-)2g$/.test(connection.effectiveType ?? ""));
}

type Idle = (run: () => void) => () => void;

const whenIdle: Idle = (run) => {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 3000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 300);
  return () => window.clearTimeout(id);
};

/**
 * Preloads every page module, one per idle period, after the first paint. Returns a function that
 * stops what has not started yet.
 */
export function preloadPagesWhenIdle(modules: { preload: () => Promise<unknown> }[] = allLazyModules, idle: Idle = whenIdle): () => void {
  if (onSlowOrMeteredNetwork()) return () => {};
  const queue = [...modules];
  let cancel = () => {};
  let stopped = false;
  const next = () => {
    const mod = queue.shift();
    if (!mod || stopped) return;
    cancel = idle(() => {
      if (stopped) return;
      mod
        .preload()
        .catch(() => {})
        .finally(next);
    });
  };
  next();
  return () => {
    stopped = true;
    cancel();
  };
}

/** The in-app path a link goes to, or null for another site, a download or a new tab. */
function inAppPath(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) return null;
  const link = target.closest("a[href]");
  if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" || link.hasAttribute("download")) return null;
  const url = new URL(link.href, window.location.href);
  return url.origin === window.location.origin && !url.pathname.startsWith("/api/") ? url.pathname : null;
}

/** Starts loading a link's page code as soon as it is pointed at, focused or touched. */
export function installLinkPreload(root: Document = document): () => void {
  const onIntent = (e: Event) => {
    const path = inAppPath(e.target);
    if (path) preloadPath(path);
  };
  root.addEventListener("pointerover", onIntent, { passive: true });
  root.addEventListener("focusin", onIntent);
  root.addEventListener("touchstart", onIntent, { passive: true });
  return () => {
    root.removeEventListener("pointerover", onIntent);
    root.removeEventListener("focusin", onIntent);
    root.removeEventListener("touchstart", onIntent);
  };
}
