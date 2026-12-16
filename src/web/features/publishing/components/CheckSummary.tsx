// The platform checks of a video in one line, for a review row: "✗ 1 fail  ! 2 warn  ✓ 1 pass".
import { Skeleton } from "../../../ui";
import { useChecks } from "../hooks";

export interface CheckSummaryProps {
  videoId: string;
}

export function CheckSummary({ videoId }: CheckSummaryProps) {
  const { data, error } = useChecks(videoId);
  if (!data) return error ? <span className="small muted">Checks not loaded</span> : <Skeleton width={110} height={12} />;
  if (!data.length) return <span className="small muted">No checks yet</span>;
  const count = (v: string) => data.filter((c) => c.verdict === v).length;
  const fail = count("fail");
  const warn = count("warn");
  const pass = count("pass");
  return (
    <span className="check-summary">
      {fail ? <span className="cs-fail">✗ {fail} fail</span> : null}
      {warn ? <span className="cs-warn">! {warn} warn</span> : null}
      {pass ? <span className="cs-pass">✓ {pass} pass</span> : null}
    </span>
  );
}
