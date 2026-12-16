// Every recorded change to a project, by a person or by Claude, with Undo: the project goes back to
// how it was just before that change.
import type { ProjectHistoryEntry, ProjectSavedView } from "../../../../../shared/contracts/projects";
import { when } from "../../../lib/format";
import { useAction } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, List, ListRow, QueryState, SkeletonRows, useConfirm } from "../../../ui";
import { listProjectHistory, projectHistoryKey, restoreProject } from "../api";

export interface ProjectHistoryProps {
  project: { id: string; name: string };
  onRestored: (saved: ProjectSavedView) => void;
}

export function ProjectHistory({ project, onRestored }: ProjectHistoryProps) {
  const history = useQuery(projectHistoryKey(project.id), () => listProjectHistory(project.id));
  return (
    <section className="stack" aria-labelledby="project-history-title">
      <div>
        <h2 className="h2" id="project-history-title">
          History
        </h2>
        <p className="muted projects-lead">Every change to this project's details, settings and instructions, by a person or by Claude. Restoring puts the project back to how it was just before that change.</p>
      </div>
      <QueryState query={history} skeleton={<SkeletonRows rows={4} />} isEmpty={(list) => !list.length} empty={<p className="muted">No changes recorded yet.</p>}>
        {(list) => (
          <List label="Changes">
            {list.map((h) => (
              <HistoryRow key={h.id} entry={h} project={project} onRestored={onRestored} />
            ))}
          </List>
        )}
      </QueryState>
    </section>
  );
}

function HistoryRow({ entry: h, project, onRestored }: { entry: ProjectHistoryEntry } & ProjectHistoryProps) {
  const confirm = useConfirm();
  const undo = useAction(() => restoreProject(project.id, h.id), { success: "Project restored", onSuccess: onRestored });
  const ask = async () => {
    const ok = await confirm(
      "Undo this change",
      `"${project.name}" goes back to how it was before ${h.byName} changed ${h.changed}. Later changes to the same fields are replaced too. You can undo the restore from this list.`,
    );
    if (ok) void undo.run();
  };
  return (
    <ListRow
      title={
        <>
          {h.byName} <span className="projects-history-verb">changed {h.changed}</span>
        </>
      }
      sub={`${when(h.at)}${h.note ? `. ${h.note}` : ""}`}
      end={
        <Button variant="ghost" size="sm" pending={undo.pending} onClick={() => void ask()}>
          Undo
        </Button>
      }
    />
  );
}
