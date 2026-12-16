// A thin bar at the top of the window while a page's code loads, shown only after 80 ms so a quick
// navigation does not flash it. The old page stays on screen meanwhile (transitions, main.tsx).
import { useEffect, useState } from "react";
import { useChunksLoading } from "../lib/lazy";

const DELAY_MS = 80;

export function RouteProgress() {
  const loading = useChunksLoading();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!loading) {
      setShown(false);
      return;
    }
    const t = setTimeout(() => setShown(true), DELAY_MS);
    return () => clearTimeout(t);
  }, [loading]);
  if (!shown) return null;
  return (
    <div className="route-progress" role="progressbar" aria-label="Loading the page">
      <span />
    </div>
  );
}
