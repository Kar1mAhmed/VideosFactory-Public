// Daily gains as bars, with a readout on hover and with the arrow keys. Every colour comes from the
// chart tokens in CSS (--chart-1, --chart-grid, --chart-axis, --chart-tip), so it follows the theme.
import { useRef, useState } from "react";
import { dayLabel, statNumber } from "../../../lib/format";

export interface DailyChartProps {
  days: string[];
  values: number[];
  /** "Views", "Likes"… */
  metric: string;
}

const W = 1000;
const H = 220;
const PAD_LEFT = 44;
const PAD_BOTTOM = 26;
const PAD_TOP = 10;

/** A round top for the axis: 4, or 1, 2, 2.5 or 5 times a power of ten. */
const niceMax = (max: number) => {
  if (max <= 4) return 4;
  const mag = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 2.5, 5, 10].find((f) => f * mag >= max) ?? 10) * mag;
};

export function DailyChart({ days, values, metric }: DailyChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const top = niceMax(Math.max(...values, 0));
  const plotW = W - PAD_LEFT;
  const plotH = H - PAD_BOTTOM - PAD_TOP;
  const base = PAD_TOP + plotH;
  const band = plotW / days.length;
  const barW = Math.max(2, Math.min(28, band - 2));
  const y = (v: number) => PAD_TOP + plotH - (v / top) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * top);
  const labelEvery = Math.ceil(days.length / 8);
  const centre = (i: number) => ((PAD_LEFT + i * band + band / 2) / W) * 100;

  if (!values.some((v) => v > 0)) {
    return (
      <div className="an-chart-empty muted small">
        No {metric.toLowerCase()} gained in this period yet. Readings start the day a video is first read, so the chart fills in over the coming days.
      </div>
    );
  }
  const pick = (clientX: number) => {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const i = Math.floor((((clientX - box.left) / box.width) * W - PAD_LEFT) / band);
    setHover(i >= 0 && i < days.length ? i : null);
  };
  const bar = (v: number, i: number) => {
    const x = PAD_LEFT + i * band + (band - barW) / 2;
    const t = y(v);
    // Bars have 4 px rounded tops (DESIGN.md "Analytics dashboard") unless too short for it.
    return base - t > 4
      ? `M${x},${base} V${t + 4} Q${x},${t} ${x + 4},${t} H${x + barW - 4} Q${x + barW},${t} ${x + barW},${t + 4} V${base} Z`
      : `M${x},${base} V${t} H${x + barW} V${base} Z`;
  };
  const showLabel = (i: number) => (i % labelEvery === 0 || i === days.length - 1) && (i === days.length - 1 || days.length - 1 - i >= labelEvery / 2);
  const tipLeft = hover == null ? 0 : centre(hover);

  return (
    <div
      ref={wrap}
      className="an-chart"
      tabIndex={0}
      role="group"
      aria-label={`${metric} gained per day. Use the arrow keys to read each day.`}
      onMouseMove={(e) => pick(e.clientX)}
      onMouseLeave={() => setHover(null)}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") setHover((h) => Math.min(days.length - 1, (h ?? -1) + 1));
        else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? days.length) - 1));
        else if (e.key === "Escape") setHover(null);
        else return;
        e.preventDefault();
      }}
      onBlur={() => setHover(null)}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
        {ticks.map((t) => (
          <line key={t} x1={PAD_LEFT} x2={W} y1={y(t)} y2={y(t)} className={t === 0 ? "an-axis" : "an-grid"} vectorEffect="non-scaling-stroke" />
        ))}
        {values.map((v, i) =>
          v > 0 ? <path key={days[i]} className={`an-bar${hover === i ? " on" : ""}${hover != null && hover !== i ? " dim" : ""}`} d={bar(v, i)} /> : null,
        )}
      </svg>
      <div className="an-yaxis" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t} style={{ "--y": `${(y(t) / H) * 100}%` }}>
            {statNumber(t)}
          </span>
        ))}
      </div>
      <div className="an-xaxis" aria-hidden="true">
        {days.map((d, i) =>
          showLabel(i) ? (
            <span key={d} style={{ "--x": `${centre(i)}%` }}>
              {dayLabel(d)}
            </span>
          ) : null,
        )}
      </div>
      {hover != null ? (
        <div className={`an-tip ${tipLeft > 60 ? "to-left" : "to-right"}`} style={{ "--x": `${tipLeft}%` }} role="status">
          <span className="an-tip-day">{dayLabel(days[hover], true)}</span>
          <strong>+{statNumber(values[hover])}</strong> {metric.toLowerCase()}
        </div>
      ) : null}
    </div>
  );
}
