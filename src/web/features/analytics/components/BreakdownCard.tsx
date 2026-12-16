// Which projects, platforms or channels bring the views: one row each, with a bar for views.
import { useMemo } from "react";
import { percent, statNumber } from "../../../lib/format";
import { Card, Table, Tabs, type Column } from "../../../ui";
import { GROUPS, type FiltersPatch } from "../hooks/useAnalyticsFilters";
import type { GroupBy, GroupRow } from "../stats";

export interface BreakdownCardProps {
  by: GroupBy;
  groups: GroupRow[];
  range: number;
  hasSeries: boolean;
  onChange: (patch: FiltersPatch) => void;
}

const GROUP_TABS = GROUPS.map((g) => ({ id: g.id, label: g.label }));

export function BreakdownCard({ by, groups, range, hasSeries, onChange }: BreakdownCardProps) {
  const group = GROUPS.find((g) => g.id === by) ?? GROUPS[0];
  const columns = useMemo<Column<GroupRow>[]>(() => {
    const top = Math.max(...groups.map((g) => g.views), 1);
    return [
      {
        id: "name",
        header: group.label,
        main: true,
        cell: (g) => (
          <span className="an-break-name" dir="auto">
            {g.name}
          </span>
        ),
      },
      {
        id: "views",
        header: "Views",
        className: "an-bar-col",
        cell: (g) => (
          <span className="an-barcell">
            <span className="an-hbar">
              <span style={{ "--w": `${(g.views / top) * 100}%` }} />
            </span>
            <strong>{statNumber(g.views)}</strong>
          </span>
        ),
      },
      { id: "videos", header: "Videos", numeric: true, cell: (g) => g.videos },
      { id: "gained", header: `Last ${range}d`, numeric: true, cell: (g) => (hasSeries ? `+${statNumber(g.gained)}` : "–") },
      { id: "perVideo", header: "Per video", numeric: true, cell: (g) => statNumber(Math.round(g.perVideo)) },
      { id: "engagement", header: "Engagement", numeric: true, cell: (g) => percent(g.engagement) },
      { id: "watched", header: "Avg watched", numeric: true, cell: (g) => percent(g.watched) },
    ];
  }, [groups, group.label, range, hasSeries]);

  return (
    <Card
      as="section"
      variant="outline"
      className="an-card"
      title={
        <div>
          <h2 className="h3">Compare</h2>
          <p className="small muted">Which {group.plural} bring the views</p>
        </div>
      }
      actions={<Tabs label="Compare by" size="sm" items={GROUP_TABS} value={by} onChange={(v) => onChange({ by: v === "project" ? "" : v })} />}
    >
      <div className="an-break-wrap">
        <Table caption={`Views by ${group.label.toLowerCase()}`} className="an-break" rows={groups} columns={columns} rowKey={(g) => g.name} />
      </div>
    </Card>
  );
}
