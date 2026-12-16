// The facts of a source: its frame and render settings, what it was made from, the videos rendered
// from it and the sources made from it.
import { Fragment } from "react";
import { Link } from "react-router-dom";
import type { SourceDetailView } from "../../../../../shared/contracts/sources";
import { languageLabel } from "../../projects";
import { RELATION_WORDS } from "../labels";

const META_LABELS: [string, string][] = [
  ["composition", "Composition"],
  ["folder", "Folder"],
  ["remotionVersion", "Remotion"],
  ["commit", "Renderer commit"],
];

const relationWord = (r: string) => RELATION_WORDS[r]?.toLowerCase() ?? r;

export interface SourceFactsProps {
  detail: SourceDetailView;
}

export function SourceFacts({ detail }: SourceFactsProps) {
  const { source: s, shown, children, videos } = detail;
  const meta = shown.meta;
  const frame =
    meta.width && meta.height
      ? `${String(meta.width)} × ${String(meta.height)}${meta.fps ? `, ${String(meta.fps)} fps` : ""}${meta.durationInFrames ? `, ${String(meta.durationInFrames)} frames` : ""}`
      : "";
  return (
    <dl className="card source-facts">
      {frame ? (
        <>
          <dt>Frame</dt>
          <dd>{frame}</dd>
        </>
      ) : null}
      {META_LABELS.filter(([k]) => typeof meta[k] === "string" && meta[k]).map(([k, label]) => (
        <Fragment key={k}>
          <dt>{label}</dt>
          <dd>{String(meta[k])}</dd>
        </Fragment>
      ))}
      <dt>Made from</dt>
      <dd>
        {s.parentId ? (
          <Link to={`/sources/${s.parentId}`}>{`${s.parentTitle ?? s.parentId} v${s.parentVersion} (${relationWord(s.relation)})`}</Link>
        ) : (
          "Nothing: an original"
        )}
      </dd>
      <dt>Videos</dt>
      <dd>
        {videos.length
          ? videos.map((v, i) => (
              <Fragment key={v.id}>
                {i ? ", " : ""}
                <Link to={`/projects/${s.projectId}/videos?video=${v.id}`}>{v.title}</Link> ({v.status}, v{v.sourceVersion}
                {v.fileRemoved ? ", file removed" : ""})
              </Fragment>
            ))
          : "Not linked to a video yet"}
      </dd>
      {children.length ? (
        <>
          <dt>Made from this</dt>
          <dd>
            {children.map((c, i) => (
              <Fragment key={c.id}>
                {i ? ", " : ""}
                <Link to={`/sources/${c.id}`}>{c.title}</Link> ({relationWord(c.relation)}
                {c.language ? `, ${languageLabel(c.language)}` : ""})
              </Fragment>
            ))}
          </dd>
        </>
      ) : null}
    </dl>
  );
}
