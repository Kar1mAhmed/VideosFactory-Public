// The shelf of one project: its reusable pieces. The search runs on the server because it also
// looks inside each COMPONENT.md; search, kind and "show retired" live in the URL.
import { useNavigate } from "react-router-dom";
import { plural } from "../../../lib/format";
import { useUrlFields } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, LinkButton, QueryState, SearchInput, Select, SkeletonRows, Switch, Toolbar } from "../../../ui";
import { componentsKey, listComponents, type ComponentListParams } from "../api";
import { KIND_OPTIONS } from "../labels";
import { ComponentsTable } from "./ComponentsTable";

export interface ComponentsListProps {
  projectId: string;
}

export function ComponentsList({ projectId }: ComponentsListProps) {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlFields({ q: "", kind: "", retired: "" });
  const params: ComponentListParams = { projectId, q: url.q.trim(), kind: url.kind, retired: url.retired === "1" };
  const list = useQuery(componentsKey(params), () => listComponents(params), { keepPreviousData: true });
  const filtered = Boolean(params.q || params.kind || params.retired);

  return (
    <QueryState
      query={list}
      skeleton={<SkeletonRows rows={5} thumb />}
      isEmpty={(d) => !d.components.length && !filtered}
      empty={
        <EmptyState
          title="No components yet"
          action={
            <LinkButton variant="ghost" to={`/projects/${projectId}/videos`}>
              See the videos
            </LinkButton>
          }
        >
          When a video here builds a piece the channel will show again, such as its mascot or a stamp, Claude saves it as a component and it appears on this
          tab. The next video fetches it instead of rebuilding it.
        </EmptyState>
      }
    >
      {(d) => (
        <>
          <p className="muted prose">
            The reusable pieces of this channel. Claude fetches one when it fits a shot instead of building it again; a piece marked Always use goes into every
            video as it is. They belong to this project only: every channel has its own.
          </p>
          <Toolbar>
            <SearchInput label="Search components" placeholder="Search by what a piece is or does" value={url.q} onChange={(q) => setUrl({ q })} />
            <Select size="sm" className="components-select" aria-label="Kind" value={url.kind} onChange={(e) => setUrl({ kind: e.target.value })}>
              <option value="">Every kind</option>
              {KIND_OPTIONS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </Select>
            <Switch label="Show retired" checked={params.retired} onChange={(on) => setUrl({ retired: on ? "1" : "" })} />
          </Toolbar>
          {d.components.length ? (
            <ComponentsTable components={d.components} onOpen={(slug) => navigate(`/components/${slug}`)} />
          ) : (
            <EmptyState
              title="Nothing matches"
              compact
              action={
                <Button variant="ghost" size="sm" onClick={() => setUrl({ q: "", kind: "", retired: "" })}>
                  Clear search and filters
                </Button>
              }
            />
          )}
          <p className="small muted">
            {plural(d.components.length, "component")}. A video keeps its own copy of each piece it used, so changing a component never changes a finished
            video.
          </p>
        </>
      )}
    </QueryState>
  );
}
