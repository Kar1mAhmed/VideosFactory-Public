// "312 / 5,000 bytes" beside a caption field; red and bold once over the platform's limit.
import { wholeNumber } from "../../../lib/format";

export interface CaptionCounterProps {
  used: number;
  max: number;
  unit: string;
}

export function CaptionCounter({ used, max, unit }: CaptionCounterProps) {
  const over = used > max;
  return (
    <span className={`caption-count${over ? " over" : ""}`}>
      {wholeNumber(used)} / {wholeNumber(max)} {unit}
      {over ? <span className="sr"> (over the limit)</span> : null}
    </span>
  );
}
