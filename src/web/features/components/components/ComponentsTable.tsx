// A project's components as a table: preview, name with its marks, kind, version, use, last change.
// Each name links to the component; hovering it starts loading that page.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { ComponentView } from "../../../../../shared/contracts/components";
import { when } from "../../../lib/format";
import { prefetchQuery } from "../../../lib/query";
import { Chip, Table, type Column } from "../../../ui";
import { componentKey, componentPreviewUrl, getComponent } from "../api";
import { kindLabel, usedText } from "../labels";

export interface ComponentsTableProps {
  components: ComponentView[];
  onOpen: (slug: string) => void;
}

const prefetch = (slug: string) => prefetchQuery(componentKey(slug), () => getComponent(slug));

export function ComponentsTable({ components, onOpen }: ComponentsTableProps) {
  const columns = useMemo<Column<ComponentView>[]>(
    () => [
      {
        id: "name",
        header: "Component",
        main: true,
        sortValue: (c) => c.name,
        cell: (c) => (
          <span className="component-cell">
            {c.hasPreview ? (
              <img className="component-thumb" src={componentPreviewUrl(c.id)} alt="" loading="lazy" />
            ) : (
              <span className="component-thumb" aria-hidden="true" />
            )}
            <span className="min-0">
              <Link className="t-name" dir="auto" to={`/components/${c.slug}`} onMouseEnter={() => prefetch(c.slug)} onFocus={() => prefetch(c.slug)}>
                {c.name}
              </Link>
              <span className="component-marks">
                {c.alwaysUse ? <Chip tone="ink">Always use</Chip> : null}
                {c.status === "retired" ? <Chip tone="soft">Retired</Chip> : null}
              </span>
              <span className="t-sub two">
                <code>{c.slug}</code>
                {c.summary ? ` · ${c.summary}` : ""}
              </span>
            </span>
          </span>
        ),
      },
      { id: "kind", header: "Kind", sortValue: (c) => kindLabel(c.kind), cell: (c) => kindLabel(c.kind) },
      { id: "version", header: "Version", numeric: true, sortValue: (c) => c.version, cell: (c) => `v${c.version}` },
      {
        id: "uses",
        header: "Used in",
        sortValue: (c) => c.uses,
        cell: (c) => (
          <>
            {usedText(c.uses)}
            {c.lastUsed ? <span className="t-sub">last {when(c.lastUsed)}</span> : null}
          </>
        ),
      },
      {
        id: "updated",
        header: "Updated",
        sortValue: (c) => c.updatedAt,
        cell: (c) => (
          <span className="muted">
            {when(c.updatedAt)}
            {c.createdByName ? <span className="t-sub">{c.createdByName}</span> : null}
          </span>
        ),
      },
    ],
    [],
  );
  return (
    <Table
      className="components"
      caption="Components of this project"
      rows={components}
      columns={columns}
      rowKey={(c) => c.id}
      onRowClick={(c) => onOpen(c.slug)}
    />
  );
}
