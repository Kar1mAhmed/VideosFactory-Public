// The saved sources, for the whole factory or for one project. The search runs on the server
// because it also looks inside each SOURCE.md; it lives in the URL.
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { fileSize, plural } from "../../../lib/format";
import { useUrlFields } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, LinkButton, QueryState, SearchInput, SkeletonRows, Toolbar } from "../../../ui";
import { listSources, sourcesKey } from "../api";
import { SourcesTable } from "./SourcesTable";

export interface SourcesListProps {
  projectId?: string;
}

export function SourcesList({ projectId }: SourcesListProps) {
  const navigate = useNavigate();
  const [url, setUrl] = useUrlFields({ q: "" });
  const q = url.q.trim();
  const list = useQuery(sourcesKey({ projectId, q }), () => listSources({ projectId, q }), { keepPreviousData: true });
  const saved = useMemo(() => (list.data?.sources ?? []).filter((s) => s.version > 0), [list.data]);
  const total = saved.reduce((n, s) => n + s.size, 0);

  return (
    <QueryState
      query={list}
      skeleton={<SkeletonRows rows={6} />}
      isEmpty={() => !saved.length && !q}
      empty={
        <EmptyState
          title="No sources yet"
          action={
            <LinkButton variant="ghost" to={projectId ? `/projects/${projectId}/videos` : "/videos"}>
              See the videos
            </LinkButton>
          }
        >
          When a Claude session finishes a video it saves the code, the plan and the script here, so the video can be changed or made again later.
        </EmptyState>
      }
    >
      {() => (
        <>
          <Toolbar>
            <SearchInput label="Search sources" placeholder="Search titles and what each source contains" value={url.q} onChange={(v) => setUrl({ q: v })} />
          </Toolbar>
          {saved.length ? (
            <SourcesTable sources={saved} inProject={Boolean(projectId)} onOpen={(id) => navigate(`/sources/${id}`)} />
          ) : (
            <EmptyState
              title="Nothing matches"
              compact
              action={
                <Button variant="ghost" size="sm" onClick={() => setUrl({ q: "" })}>
                  Clear search
                </Button>
              }
            />
          )}
          <p className="small muted">
            {plural(saved.length, "source")}, {fileSize(total)} in total. Files shared between sources are stored once.
          </p>
        </>
      )}
    </QueryState>
  );
}
