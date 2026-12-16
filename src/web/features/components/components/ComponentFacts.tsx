// The preview picture and the facts Claude reads: when to use it and not, use, what it needs, where
// it came from.
import { Fragment } from "react";
import { Link } from "react-router-dom";
import type { ComponentView } from "../../../../../shared/contracts/components";
import { componentPreviewUrl } from "../api";
import { usedText } from "../labels";

export interface ComponentFactsProps {
  component: ComponentView;
  /** Slugs of the components this one needs (from its manifest). */
  needs: string[];
}

export function ComponentFacts({ component: c, needs }: ComponentFactsProps) {
  return (
    <div className="source-side">
      {c.hasPreview ? (
        <a href={componentPreviewUrl(c.id)} target="_blank" rel="noreferrer" className="card component-preview">
          <img src={componentPreviewUrl(c.id, c.updatedAt)} alt={`Preview of ${c.name}`} />
        </a>
      ) : null}
      <dl className="card source-facts">
        <dt>Use when</dt>
        <dd>{c.useWhen || <span className="muted">Not written</span>}</dd>
        <dt>Not for</dt>
        <dd>{c.avoidWhen || <span className="muted">Not written</span>}</dd>
        <dt>Used in</dt>
        <dd>{usedText(c.uses)}</dd>
        {needs.length ? (
          <>
            <dt>Needs</dt>
            <dd>
              {needs.map((s, i) => (
                <Fragment key={s}>
                  {i ? ", " : ""}
                  <Link to={`/components/${s}`}>{s}</Link>
                </Fragment>
              ))}
            </dd>
          </>
        ) : null}
        {c.originSource ? (
          <>
            <dt>Lifted from</dt>
            <dd>
              <Link to={`/sources/${c.originSource}`}>{c.originSource}</Link>
            </dd>
          </>
        ) : null}
        {c.forkedFrom ? (
          <>
            <dt>Variant of</dt>
            <dd>
              <Link to={`/components/${c.forkedFrom}`}>{c.forkedFrom}</Link>
            </dd>
          </>
        ) : null}
      </dl>
    </div>
  );
}
