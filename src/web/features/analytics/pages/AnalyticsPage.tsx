// How published videos perform. Filters (in the URL, so a view can be shared), the headline numbers
// for the chosen period ("Mine only" keeps it all to the projects the person owns), a daily chart, a breakdown by project / platform / channel, then every video
// with sortable headers and the columns the person picks (kept in this browser). Numbers come from
// the stats job (every 6 hours) and from a fresh read when the page opens (useStatsRefresh).
import { PLATFORM_LABELS, type Platform } from "../../../../../shared/domain/platforms";
import { useMemo } from "react";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, LinkButton, PageHead, QueryState, useToast } from "../../../ui";
import { useAuth } from "../../auth";
import { PROJECTS_KEY, listProjects } from "../../projects";
import { getStatsReport, reportKey } from "../api";
import { sortStats } from "../columns";
import { AnalyticsFilters } from "../components/AnalyticsFilters";
import { AnalyticsSkeleton } from "../components/AnalyticsSkeleton";
import { BreakdownCard } from "../components/BreakdownCard";
import { ChartCard } from "../components/ChartCard";
import { KpiRow } from "../components/KpiRow";
import { LearnBanner } from "../components/LearnBanner";
import { SyncStatus } from "../components/SyncStatus";
import { VideosCard } from "../components/VideosCard";
import { downloadCsv, statsCsv } from "../csv";
import { useAnalyticsFilters } from "../hooks/useAnalyticsFilters";
import { useColumns } from "../hooks/useColumns";
import { useStatsRefresh } from "../hooks/useStatsRefresh";
import { useStatsView } from "../hooks/useStatsView";

export function AnalyticsPage() {
  const toast = useToast();
  const { filters: f, set, filtered, clear } = useAnalyticsFilters();
  const columns = useColumns();
  const projects = useQuery(PROJECTS_KEY, listProjects, { staleTime: 60_000 });
  // Twice the period: the period itself and the one before, for the change in views.
  const report = useQuery(reportKey(f.range * 2, f.project), () => getStatsReport(f.range * 2, f.project), { keepPreviousData: true });
  const { reading, refresh } = useStatsRefresh(f.project);
  const { user } = useAuth();
  const mineOn = f.mine === "1";
  const myProjects = useMemo(
    () => (mineOn ? new Set((projects.data ?? []).filter((x) => x.ownerId === user.id).map((x) => x.id)) : null),
    [mineOn, projects.data, user.id],
  );
  const view = useStatsView(report.data, f, myProjects);
  const selectedProject = projects.data?.find((p) => p.id === f.project);

  const exportCsv = () => {
    if (!view.rows.length) {
      toast("Nothing to export: no videos match the filters.", { tone: "danger" });
      return;
    }
    const rows = sortStats(view.rows, f.sort, view.contextOf);
    downloadCsv(
      `analytics-${new Date().toISOString().slice(0, 10)}.csv`,
      statsCsv({ rows, columns: columns.visible, contextOf: view.contextOf, rangeDays: f.range }),
    );
  };

  return (
    <div className="page an-page">
      <PageHead title="Analytics" lead="How published videos perform. Numbers are read from the platforms when you open this page and every 6 hours.">
        <SyncStatus reading={reading} lastSync={view.lastSync} />
        <Button variant="ghost" size="sm" pending={refresh.pending} pendingLabel="Reading…" onClick={() => void refresh.run()}>
          Refresh
        </Button>
      </PageHead>

      <AnalyticsFilters
        filters={f}
        projects={(projects.data ?? []).filter((x) => !myProjects || myProjects.has(x.id))}
        platforms={view.platforms}
        channels={view.channels}
        filtered={filtered}
        onChange={set}
        onClear={clear}
      />

      {view.problems.map((c) => (
        <div key={c.id} className="notice danger" role="alert">
          <strong>{c.name}</strong> ({PLATFORM_LABELS[c.platform as Platform] ?? c.platform}, {c.projectName}): {c.error}
        </div>
      ))}

      {mineOn && !projects.data ? (
        // Whose projects these are is not known yet: show nothing rather than everyone's numbers.
        <QueryState query={projects} skeleton={<AnalyticsSkeleton />}>
          {() => null}
        </QueryState>
      ) : (
        <QueryState
          query={report}
          skeleton={<AnalyticsSkeleton />}
          isEmpty={(d) => !d.rows.length}
          empty={
            <EmptyState
              title="Nothing posted yet"
              action={
                <LinkButton variant="ghost" to="/publishing">
                  Open Publishing
                </LinkButton>
              }
            >
              <p className="muted">Once videos are posted to a connected channel, their views and engagement show here.</p>
            </EmptyState>
          }
        >
          {() =>
            !view.rows.length ? (
              <EmptyState
                title="Nothing matches"
                action={
                  <Button variant="ghost" size="sm" onClick={clear}>
                    Clear search and filters
                  </Button>
                }
              />
            ) : (
              <>
                <KpiRow
                  sums={view.sums}
                  videos={view.rows.length}
                  range={f.range}
                  hasSeries={view.hasSeries}
                  gainedNow={view.gainedNow}
                  gainedBefore={view.gainedBefore}
                />
                <ChartCard metric={f.metric} range={f.range} days={view.days} daily={view.daily} hasSeries={view.hasSeries} onChange={set} />
                <BreakdownCard by={f.by} groups={view.groups} range={f.range} hasSeries={view.hasSeries} onChange={set} />
                {selectedProject ? <LearnBanner project={selectedProject} /> : null}
                <VideosCard
                  rows={view.rows}
                  resetKey={JSON.stringify(f)}
                  filtered={filtered}
                  visible={columns.visible}
                  chosen={columns.chosen}
                  onToggleColumn={columns.toggle}
                  onResetColumns={columns.reset}
                  contextOf={view.contextOf}
                  range={f.range}
                  sort={f.sort}
                  onSort={(s) => set({ sort: s.id === "views" ? "" : s.id, dir: s.dir === "asc" ? "asc" : "" })}
                  exportButton={
                    <Button variant="ghost" size="sm" onClick={exportCsv} title="Download these videos as a CSV file: the current filters, sort and columns">
                      Export CSV
                    </Button>
                  }
                />
                <p className="small muted">
                  Views, likes and comments are live. Watch time, average watched, shares and subscribers come from YouTube Analytics, which is 2–3 days behind,
                  so new videos show "–" there at first. Daily gains start from each video's first reading.
                </p>
              </>
            )
          }
        </QueryState>
      )}
    </div>
  );
}
