// Scroll position per history entry: a new page starts at the top; Back and Forward return to where
// the person was. Replacing the URL (a filter, a tab kept in the URL) leaves the scroll alone.
import { useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const positions = new Map<string, number>();
const RESTORE_FOR_MS = 1500;
const STOP_ON = ["wheel", "touchstart", "keydown", "pointerdown"] as const;

export function ScrollRestoration() {
  const location = useLocation();
  const type = useNavigationType();
  const key = useRef(location.key);

  // Remember where each entry was scrolled to.
  useEffect(() => {
    const save = () => positions.set(key.current, window.scrollY);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, []);

  useLayoutEffect(() => {
    key.current = location.key;
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (type === "PUSH") {
      window.scrollTo(0, 0);
      return;
    }
    if (type !== "POP") return;
    const target = positions.get(location.key) ?? 0;
    // The page may still be loading its data: keep trying until it is tall enough, briefly.
    const until = Date.now() + RESTORE_FOR_MS;
    let frame = 0;
    const tryRestore = () => {
      window.scrollTo(0, target);
      if (Math.abs(window.scrollY - target) > 2 && Date.now() < until) frame = requestAnimationFrame(tryRestore);
    };
    tryRestore();
    // The moment the person scrolls in any way (wheel, touch, a key such as PageDown or Space, the
    // scrollbar), their scroll wins and the restore stops.
    const stop = () => {
      cancelAnimationFrame(frame);
      for (const type of STOP_ON) window.removeEventListener(type, stop, true);
    };
    for (const type of STOP_ON) window.addEventListener(type, stop, { capture: true, passive: true });
    return stop;
  }, [location.key, type]);

  return null;
}
