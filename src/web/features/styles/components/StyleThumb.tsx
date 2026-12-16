// A style shown by a real example frame. A style without frames shows an empty 9:16 box that says so:
// never a drawn stand-in, which misled people into thinking a style was finished. The box keeps the
// 9:16 shape before the picture arrives, so lists do not jump.
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { assetUrl } from "../../../lib/http";

export interface StyleThumbProps {
  style: Pick<StyleListItem, "cover">;
}

export function StyleThumb({ style }: StyleThumbProps) {
  return (
    <div className="style-thumb">
      {style.cover ? (
        <img src={assetUrl(style.cover)} alt="" loading="lazy" decoding="async" />
      ) : (
        <span className="style-thumb-empty small muted">No frames yet</span>
      )}
    </div>
  );
}
