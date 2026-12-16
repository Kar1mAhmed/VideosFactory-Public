// A row's daily views as a small line, in the chart colour (--chart-1 through currentColor).
import { statNumber } from "../../../lib/format";

export interface SparklineProps {
  values: number[];
}

const W = 72;
const H = 22;

export function Sparkline({ values }: SparklineProps) {
  if (!values.length || values.every((v) => v === 0)) return <span className="muted">–</span>;
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? W / (values.length - 1) : 0;
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(H - 2 - (v / max) * (H - 4)).toFixed(1)}`).join(" ");
  return (
    <svg className="an-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-label={`Daily views, peak ${statNumber(max)}`} role="img">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
