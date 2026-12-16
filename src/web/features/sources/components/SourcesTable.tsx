// Saved sources as a table: title and id, project, language, version, size, when saved. Each title
// links to the source; hovering it starts loading that page.
import { useMemo } from "react";
import { Link } from "react-router-dom";
import type { SourceView } from "../../../../../shared/contracts/sources";
import { fileSize, plural, when } from "../../../lib/format";
import { prefetchQuery } from "../../../lib/query";
import { Table, type Column } from "../../../ui";
import { languageLabel } from "../../projects";
import { getSource, sourceKey } from "../api";
import { RELATION_WORDS } from "../labels";

export interface SourcesTableProps {
  sources: SourceView[];
  /** Hide the project column (inside a project). */
  inProject: boolean;
  onOpen: (id: string) => void;
}

const prefetch = (id: string) => prefetchQuery(sourceKey(id), () => getSource(id));

export function SourcesTable({ sources, inProject, onOpen }: SourcesTableProps) {
  const columns = useMemo<Column<SourceView>[]>(() => {
    const all: (Column<SourceView> | null)[] = [
      {
        id: "title",
        header: "Source",
        main: true,
        sortValue: (s) => s.title,
        cell: (s) => (
          <>
            <Link className="t-name" dir="auto" to={`/sources/${s.id}`} onMouseEnter={() => prefetch(s.id)} onFocus={() => prefetch(s.id)}>
              {s.title}
            </Link>
            <span className="t-sub two">
              <code>{s.id}</code>
              {s.relation ? ` · ${RELATION_WORDS[s.relation]} of ${s.parentTitle ?? s.parentId}` : ""}
              {s.summary ? ` · ${s.summary}` : ""}
            </span>
          </>
        ),
      },
      inProject ? null : { id: "project", header: "Project", sortValue: (s) => s.projectName, cell: (s) => s.projectName },
      { id: "language", header: "Language", cell: (s) => languageLabel(s.language) || <span className="muted">Not set</span> },
      { id: "version", header: "Version", numeric: true, sortValue: (s) => s.version, cell: (s) => `v${s.version}` },
      {
        id: "size",
        header: "Size",
        numeric: true,
        sortValue: (s) => s.size,
        cell: (s) => (
          <>
            {fileSize(s.size)}
            <span className="t-sub">{plural(s.fileCount, "file")}</span>
          </>
        ),
      },
      {
        id: "saved",
        header: "Saved",
        sortValue: (s) => s.updatedAt,
        cell: (s) => (
          <span className="muted">
            {when(s.updatedAt)}
            {s.createdByName ? <span className="t-sub">{s.createdByName}</span> : null}
          </span>
        ),
      },
    ];
    return all.filter((c): c is Column<SourceView> => c !== null);
  }, [inProject]);
  return <Table className="sources" caption="Saved sources" rows={sources} columns={columns} rowKey={(s) => s.id} onRowClick={(s) => onOpen(s.id)} />;
}
