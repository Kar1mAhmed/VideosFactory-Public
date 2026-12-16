// Who uses a key: the server, or the projects that picked it (the first few, linked to their Voice tab).
import { Link } from "react-router-dom";
import type { KeyProviderView, KeyView } from "../../../../../shared/contracts/settings";
import { plural } from "../../../lib/format";

export interface KeyUsageProps {
  apiKey: KeyView;
  provider: KeyProviderView;
}

const SHOWN_PROJECTS = 4;

export function KeyUsage({ apiKey: k, provider: p }: KeyUsageProps) {
  if (p.serverOnly) return <>{p.id === "modal" ? "Used by the server: each job picks one of these keys at random" : "Used by the server for every project"}</>;
  if (!k.projects.length) return <>No project uses it yet</>;
  const more = k.projects.length - SHOWN_PROJECTS;
  return (
    <>
      Used by{" "}
      {k.projects.slice(0, SHOWN_PROJECTS).map((pr, i) => (
        <span key={pr.id}>
          {i ? ", " : ""}
          <Link to={`/projects/${pr.id}/voice`}>{pr.name}</Link>
        </span>
      ))}
      {more > 0 ? ` and ${plural(more, "more project")}` : ""}
    </>
  );
}
