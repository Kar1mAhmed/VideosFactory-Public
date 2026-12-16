// The key under a list that uses PlatformStrip or PlatformCell: the same marks, glyphs and words.
import type { PostState } from "../../../../../shared/domain/publishing";
import { STATE_LABEL, STATE_MARK } from "../labels";

const ORDER: PostState[] = ["posted", "scheduled", "posting", "failed", "none"];

export function PlatformLegend() {
  return (
    <span className="plegend small muted" aria-label="Key">
      {ORDER.map((s) => (
        <span key={s} className="plegend-item">
          <span className={`pmark s-${s}`} aria-hidden="true">
            {STATE_MARK[s]}
          </span>
          {STATE_LABEL[s]}
        </span>
      ))}
    </span>
  );
}
