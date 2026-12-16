// The headline numbers for the filtered videos: total views (sun yellow), views gained in the period
// against the period before, engagement, average watched, watch time, subscribers.
import { percent, statNumber } from "../../../lib/format";
import type { Totals } from "../stats";
import { Kpi } from "./Kpi";

export interface KpiRowProps {
  sums: Totals;
  videos: number;
  range: number;
  hasSeries: boolean;
  gainedNow: number;
  gainedBefore: number;
}

export function KpiRow({ sums, videos, range, hasSeries, gainedNow, gainedBefore }: KpiRowProps) {
  return (
    <section className="an-kpis" aria-label="Totals">
      <Kpi headline label="Total views" value={statNumber(sums.views)} note={`${sums.measured} of ${videos} videos read`} />
      <Kpi
        label={`Views, last ${range} days`}
        value={hasSeries ? `+${statNumber(gainedNow)}` : "–"}
        delta={hasSeries && gainedBefore ? ((gainedNow - gainedBefore) / gainedBefore) * 100 : null}
        note={!hasSeries ? "Fills in as daily readings come in" : gainedBefore ? `vs previous ${range} days` : "No earlier period to compare"}
      />
      <Kpi label="Engagement" value={percent(sums.engagement)} note="Likes, comments, shares per view" />
      <Kpi
        label="Average watched"
        value={percent(sums.avgWatched)}
        note={sums.avgWatched == null ? "YouTube Analytics, 2–3 days behind" : "Share of each video watched"}
      />
      <Kpi label="Watch time" value={`${statNumber(sums.hoursWatched)} h`} note="Hours watched in total" />
      <Kpi label="Subscribers gained" value={statNumber(sums.subscribers)} note={`${statNumber(sums.likes)} likes · ${statNumber(sums.comments)} comments`} />
    </section>
  );
}
