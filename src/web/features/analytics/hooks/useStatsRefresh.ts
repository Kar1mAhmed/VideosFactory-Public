// Fresh numbers: the page asks for a read when it opens and every 10 minutes while it is visible
// (the server skips channels read in the last 15 minutes, so this costs little quota), and Refresh
// asks for one now and says what it read.
import { useCallback, useEffect, useState } from "react";
import type { StatsSyncSummary } from "../../../../../shared/contracts/analytics";
import { plural } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { invalidate } from "../../../lib/query";
import { ANALYTICS_KEY, refreshStats } from "../api";

const EVERY_MS = 10 * 60_000;

const summary = (r: StatsSyncSummary) => {
  const read = r.channels - r.skipped;
  if (r.errors.length) return `Read ${plural(r.videos, "video")}; ${plural(r.errors.length, "channel")} had a problem`;
  return read ? `Read ${plural(r.videos, "video")} from ${plural(read, "channel")}` : "Already up to date (read less than a minute ago)";
};

export function useStatsRefresh(projectId: string) {
  const [auto, setAuto] = useState(false);

  const readAuto = useCallback(async () => {
    setAuto(true);
    try {
      const r = await refreshStats({ projectId, auto: true });
      if (r.channels - r.skipped > 0) await invalidate(ANALYTICS_KEY);
    } catch {
      // A background read that fails says nothing; the numbers on screen stay.
    } finally {
      setAuto(false);
    }
  }, [projectId]);

  useEffect(() => {
    void readAuto();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") void readAuto();
    }, EVERY_MS);
    return () => clearInterval(t);
  }, [readAuto]);

  const manual = useAction(
    async () => {
      const r = await refreshStats({ projectId, auto: false });
      await invalidate(ANALYTICS_KEY);
      if (r.errors.length) throw new Error(summary(r));
      return r;
    },
    { success: summary },
  );

  return { reading: auto || manual.pending, refresh: manual };
}
