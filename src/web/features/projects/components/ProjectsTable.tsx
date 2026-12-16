// The projects list: one row per project with its colour, style frame, status, owner and pace.
// Hovering or focusing a project starts loading its page (code and data), so the click is instant.
import type { ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { ProjectListItem } from "../../../../../shared/contracts/projects";
import { when } from "../../../lib/format";
import { prefetchQuery } from "../../../lib/query";
import { StatusChip, Table, type Column } from "../../../ui";
import { StyleThumb } from "../../styles";
import { getProject, projectKey } from "../api";
import { languageLabel } from "../labels";
import { preloadProjectPage } from "../preload";
import { STATUS_LABEL, STATUS_TONE } from "../labels";

export interface ProjectsTableProps {
  rows: ProjectListItem[];
  empty: ReactNode;
}

const prefetch = (id: string) => {
  preloadProjectPage();
  prefetchQuery(projectKey(id), () => getProject(id));
};

const columns: Column<ProjectListItem>[] = [
  {
    id: "project",
    header: "Project",
    main: true,
    cell: (p) => (
      <div className="projects-cell">
        <span className={`projects-dot bg-${p.color}`} aria-hidden="true" />
        <span className="min-0">
          <Link to={`/projects/${p.id}`} className="t-name" dir="auto" onMouseEnter={() => prefetch(p.id)} onFocus={() => prefetch(p.id)}>
            {p.name}
          </Link>
          {p.description ? (
            <span className="t-sub" dir="auto">
              {p.description}
            </span>
          ) : null}
          <span className="t-slug">{p.slug}</span>
        </span>
      </div>
    ),
  },
  { id: "status", header: "Status", cell: (p) => <StatusChip tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</StatusChip> },
  {
    id: "style",
    header: "Style",
    cell: (p) => (
      <span className="projects-style">
        <span className="projects-thumb">{p.styleTokens ? <StyleThumb style={{ cover: p.styleCover }} /> : null}</span>
        <span>{p.styleName ?? "None"}</span>
      </span>
    ),
  },
  { id: "owner", header: "Owner", cell: (p) => p.ownerName ?? <span className="muted">Unassigned</span> },
  { id: "language", header: "Language", cell: (p) => languageLabel(p.language) },
  { id: "videos", header: "Videos", cell: (p) => `${p.settings.videoLengthSec} s, ${p.settings.postsPerDay} a day` },
  { id: "updated", header: "Updated", cell: (p) => <span className="muted">{when(p.updatedAt)}</span> },
];

export function ProjectsTable({ rows, empty }: ProjectsTableProps) {
  const nav = useNavigate();
  return <Table rows={rows} columns={columns} rowKey={(p) => p.id} caption="Projects" onRowClick={(p) => nav(`/projects/${p.id}`)} empty={empty} className="projects-table" />;
}
