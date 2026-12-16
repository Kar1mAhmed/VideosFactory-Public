// The dashboard's home: every project, searchable and filtered by status. The list is cached, so
// coming back shows it at once; search, filter and sort live in the URL. "Mine only", once turned
// on, stays on every time the page opens until the tab is closed. A creator also sees the start
// guide's card (features/guide) until every step of it is done.
import { Suspense, useCallback, useMemo } from "react";
import { useAuth } from "../../auth";
import { guidePagesModule } from "../../guide";
import { useSessionUrlFlag, useUrlFields } from "../../../lib/hooks";
import { Button, EmptyState, LinkButton, PageHead, QueryState } from "../../../ui";
import { ProjectsSkeleton } from "../components/ProjectsSkeleton";
import { ProjectsTable } from "../components/ProjectsTable";
import { ProjectsToolbar, type StatusFilter } from "../components/ProjectsToolbar";
import { useProjects } from "../hooks";
import { countByStatus, filterProjects } from "../project-filter";
import { isProjectStatus } from "../labels";

const GuideBanner = guidePagesModule.page("GuideBanner");

export function ProjectsPage() {
  const { user } = useAuth();
  const projects = useProjects();
  const [url, setUrl] = useUrlFields({ q: "", status: "all", sort: "updated", mine: "" });
  const { q: query, sort } = url;
  const status: StatusFilter = isProjectStatus(url.status) ? url.status : "all";
  const mine = url.mine === "1";
  const setMine = useCallback((on: boolean) => setUrl({ mine: on ? "1" : "" }), [setUrl]);
  useSessionUrlFlag("projects-mine", mine, setMine);

  const all = projects.data;
  const counts = useMemo(() => (all ? countByStatus(all) : null), [all]);
  const shown = useMemo(() => (all ? filterProjects(all, { query, status, mineOf: mine ? user.id : null, sort }) : []), [all, query, status, mine, user.id, sort]);

  const clear = () => setUrl({ q: "", status: "all", mine: "" });

  return (
    <div className="page">
      <PageHead title="Projects" lead="Each project is one channel: its own style, instructions and settings.">
        <LinkButton to="/projects/new">New project</LinkButton>
      </PageHead>
      {user.kind === "creator" ? (
        <Suspense fallback={null}>
          <GuideBanner />
        </Suspense>
      ) : null}
      <QueryState
        query={projects}
        skeleton={<ProjectsSkeleton />}
        isEmpty={(list) => !list.length}
        empty={
          <EmptyState title="No projects yet" action={<LinkButton to="/projects/new">Create the first project</LinkButton>}>
            A project holds everything one channel needs: the style, the instructions and the settings.
          </EmptyState>
        }
      >
        {(list) => (
          <div className="stack">
            <ProjectsToolbar
              query={query}
              onQuery={(q) => setUrl({ q })}
              status={status}
              onStatus={(next) => setUrl({ status: next })}
              counts={counts}
              mine={mine}
              onMine={setMine}
              sort={sort}
              onSort={(next) => setUrl({ sort: next })}
            />
            <ProjectsTable
              rows={shown}
              empty={
                <EmptyState
                  compact
                  title="Nothing matches"
                  action={
                    <Button variant="ghost" size="sm" onClick={clear}>
                      Clear search and filters
                    </Button>
                  }
                />
              }
            />
            <p className="small muted">
              Showing {shown.length} of {list.length} projects
            </p>
          </div>
        )}
      </QueryState>
    </div>
  );
}
