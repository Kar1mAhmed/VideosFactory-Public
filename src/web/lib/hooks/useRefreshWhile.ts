// Polling with an end: refreshes on a timer only while something is under way and the tab is visible.
import { useEffect, useRef } from "react";

/**
 * Calls `refresh` every `ms` while `active` is true and the tab is visible; stops when the tab is
 * hidden and refreshes once as soon as it is shown again.
 */
export function useRefreshWhile(active: boolean, refresh: () => unknown, ms = 10_000) {
  const latest = useRef(refresh);
  latest.current = refresh;
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer === null) timer = setInterval(() => void latest.current(), ms);
    };
    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") stop();
      else {
        void latest.current();
        start();
      }
    };
    if (document.visibilityState !== "hidden") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [active, ms]);
}
