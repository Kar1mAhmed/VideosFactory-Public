// One style in a grid: its frame, name and technique (and how many frames it still needs), no box around it. A link to the style's page,
// or (with `content`) only the frame and text, for an option of StylePicker's radio group.
import { Link } from "react-router-dom";
import type { StyleListItem } from "../../../../../shared/contracts/styles";
import { MIN_EXAMPLE_FRAMES } from "../../../../../shared/domain/style";
import { prefetchQuery } from "../../../lib/query";
import { getStyle, styleKey } from "../api";
import { techniqueLabel } from "../style-filter";
import { StyleThumb } from "./StyleThumb";

export interface StyleCardProps {
  style: StyleListItem;
  /** Only the frame and the text, without the link (the picker's radio option wraps it). */
  content?: boolean;
}

/** The card's accessible name: the style and its technique. */
export const styleCardLabel = (s: StyleListItem) => `${s.name}, ${techniqueLabel(s.tokens.rendering.technique)}`;

/** The line on a style that cannot be picked yet. */
const framesMissingLabel = (s: StyleListItem) => {
  const n = MIN_EXAMPLE_FRAMES - s.frames;
  return `Needs ${n} more example frame${n === 1 ? "" : "s"}`;
};

export function StyleCard({ style: s, content }: StyleCardProps) {
  const body = (
    <>
      <StyleThumb style={s} />
      <span className="style-card-text">
        <span className="style-card-name">{s.name}</span>
        <span className="small muted">{techniqueLabel(s.tokens.rendering.technique)}</span>
        {s.frames < MIN_EXAMPLE_FRAMES ? <span className="small style-card-warn">{framesMissingLabel(s)}</span> : null}
      </span>
    </>
  );
  if (content) return body;
  const prefetch = () => prefetchQuery(styleKey(s.id), () => getStyle(s.id));
  return (
    <Link to={`/styles/${s.id}`} aria-label={styleCardLabel(s)} className="style-card" onMouseEnter={prefetch} onFocus={prefetch}>
      {body}
    </Link>
  );
}
