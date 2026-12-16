// The video sources that used a component, and which of its versions each took.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { ComponentUseView } from "../../../../../shared/contracts/components";
import { when } from "../../../lib/format";
import { Table, type Column } from "../../../ui";

export interface ComponentUsesTableProps {
  uses: ComponentUseView[];
  onOpen: (sourceId: string) => void;
}

export function ComponentUsesTable({ uses, onOpen }: ComponentUsesTableProps) {
  const columns = useMemo<Column<ComponentUseView>[]>(
    () => [
      {
        id: "source",
        header: "Video source",
        main: true,
        cell: (u) => (
          <>
            <Link className="t-name" dir="auto" to={`/sources/${u.sourceId}`}>
              {u.title}
            </Link>
            <span className="t-sub">
              <code>{u.sourceId}</code>
            </span>
          </>
        ),
      },
      { id: "project", header: "Project", cell: (u) => u.projectName },
      {
        id: "version",
        header: "Component version",
        cell: (u) => (
          <>
            v{u.version}
            {u.modified ? <span className="t-sub">its copy was changed in the video</span> : null}
          </>
        ),
      },
      { id: "saved", header: "Saved", cell: (u) => <span className="muted">{when(u.usedAt)}</span> },
    ],
    [],
  );
  return (
    <Table caption="Videos that used it" rows={uses} columns={columns} rowKey={(u) => `${u.sourceId}-${u.version}`} onRowClick={(u) => onOpen(u.sourceId)} />
  );
}
