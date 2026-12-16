// The daily chart in its card, with the metric and the period as small segmented controls.
import { statNumber } from "../../../lib/format";
import { Card, Tabs } from "../../../ui";
import { METRICS, RANGES, type FiltersPatch, type Metric, type Range } from "../hooks/useAnalyticsFilters";
import { DailyChart } from "./DailyChart";

export interface ChartCardProps {
  metric: Metric;
  range: Range;
  days: string[];
  daily: number[];
  hasSeries: boolean;
  onChange: (patch: FiltersPatch) => void;
}

const METRIC_TABS = METRICS.map((m) => ({ id: m.id, label: m.label }));
const RANGE_TABS = RANGES.map((r) => ({ id: String(r), label: `${r}d`, title: `Last ${r} days` }));

export function ChartCard({ metric, range, days, daily, hasSeries, onChange }: ChartCardProps) {
  const label = METRICS.find((m) => m.id === metric)?.label ?? "Views";
  return (
    <Card
      as="section"
      variant="outline"
      className="an-card"
      title={
        <div>
          <h2 className="h3">{label} gained per day</h2>
          <p className="small muted">
            {hasSeries ? `${statNumber(daily.reduce((a, b) => a + b, 0))} in the last ${range} days` : "Daily readings start when a video is first read"}
          </p>
        </div>
      }
      actions={
        <>
          <Tabs label="Metric" size="sm" items={METRIC_TABS} value={metric} onChange={(v) => onChange({ metric: v === "views" ? "" : v })} />
          <Tabs label="Period" size="sm" items={RANGE_TABS} value={String(range)} onChange={(v) => onChange({ range: v === "30" ? "" : v })} />
        </>
      }
    >
      <DailyChart days={days} values={daily} metric={label} />
    </Card>
  );
}
