// Tasks: a simple team to-do list. Open (In progress, then To do, each highest priority first) or
// Done; a filter by person (everyone, you, unassigned, anyone) and a search, all kept in the URL;
// a quick-add box; a tick and a "More" menu on every row; and a dialog to add or edit a task.
import { useState } from "react";
import type { TaskListName, TaskView } from "../../../../../shared/contracts/tasks";
import { useAuth } from "../../auth";
import { TEAM_KEY, listTeam } from "../../team";
import { useUrlFields } from "../../../lib/hooks";
import { useQuery } from "../../../lib/query";
import { Button, EmptyState, PageHead, QueryState, SearchInput, Select, SkeletonRows, Tabs, Toolbar } from "../../../ui";
import { listTasks, tasksKey } from "../api";
import { QuickAdd } from "../components/QuickAdd";
import { TaskDialog } from "../components/TaskDialog";
import { TaskRow } from "../components/TaskRow";
import { filterTasks, quickAddAssignee } from "../filters";

function Section({ title, tasks, listKey, onOpen }: { title?: string; tasks: TaskView[]; listKey: string; onOpen: (t: TaskView) => void }) {
  if (!tasks.length) return null;
  return (
    <section className="task-section" aria-label={title}>
      {title ? (
        <h2 className="task-section-head">
          {title} <span className="muted">{tasks.length}</span>
        </h2>
      ) : null}
      <div className="task-list" role="list">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} listKey={listKey} onOpen={() => onOpen(t)} />
        ))}
      </div>
    </section>
  );
}

export function TasksPage() {
  const { user } = useAuth();
  const [url, setUrl] = useUrlFields({ list: "open", who: "", q: "", mine: "" });
  // "mine=1" was the old "Mine only" switch; links to it still work.
  const who = url.who || (url.mine === "1" ? "me" : "");
  const list: TaskListName = url.list === "done" ? "done" : "open";
  const key = tasksKey(list);
  const tasks = useQuery(key, () => listTasks(key), { keepPreviousData: true });
  const people = useQuery(TEAM_KEY, listTeam, { staleTime: 60_000 });
  const active = (people.data?.users ?? []).filter((p) => p.is_active === 1);
  const [editing, setEditing] = useState<TaskView | "new" | null>(null);

  const quickId = quickAddAssignee(who, user.id);
  const quickName = quickId === user.id ? "you" : (active.find((p) => p.id === quickId)?.name ?? null);
  const filtered = Boolean(who || url.q);

  return (
    <div className="page">
      <PageHead title="Tasks" lead="Who is doing what. Add a task, give it a priority and assign it to someone.">
        <Button onClick={() => setEditing("new")}>New task</Button>
      </PageHead>
      <Toolbar
        end={
          <div className="task-filters">
            <Select
              size="sm"
              aria-label="Whose tasks"
              value={who}
              onChange={(e) => setUrl({ who: e.target.value, mine: "" })}
              options={[
                { value: "", label: "Everyone" },
                { value: "me", label: "Assigned to me" },
                { value: "none", label: "Unassigned" },
                ...active.filter((p) => p.id !== user.id).map((p) => ({ value: p.id, label: p.name })),
              ]}
            />
            <SearchInput label="Search tasks" placeholder="Search" value={url.q} onChange={(q) => setUrl({ q })} />
          </div>
        }
      >
        <Tabs
          label="Which tasks"
          size="sm"
          value={list}
          onChange={(id) => setUrl({ list: id })}
          items={[
            { id: "open", label: "Open", count: tasks.data?.counts.open },
            { id: "done", label: "Done", count: tasks.data?.counts.done },
          ]}
        />
      </Toolbar>
      {list === "open" ? <QuickAdd assigneeId={quickId} assigneeName={quickName} /> : null}
      <QueryState query={tasks} skeleton={<SkeletonRows rows={5} />}>
        {(data) => {
          const shown = filterTasks(data.tasks, who, url.q, user.id);
          if (!shown.length)
            return (
              <EmptyState title={filtered ? "No tasks match" : list === "done" ? "Nothing done yet" : "No open tasks"}>
                {filtered ? (
                  <Button variant="ghost" size="sm" onClick={() => setUrl({ who: "", q: "", mine: "" })}>
                    Clear filters
                  </Button>
                ) : list === "done" ? (
                  "Finished tasks show here."
                ) : (
                  "Type one in the box above, or use New task."
                )}
              </EmptyState>
            );
          return (
            <div className="stack">
              {list === "open" ? (
                <>
                  <Section title="In progress" tasks={shown.filter((t) => t.status === "doing")} listKey={key} onOpen={setEditing} />
                  <Section title="To do" tasks={shown.filter((t) => t.status === "todo")} listKey={key} onOpen={setEditing} />
                </>
              ) : (
                <Section tasks={shown} listKey={key} onOpen={setEditing} />
              )}
            </div>
          );
        }}
      </QueryState>
      {editing ? <TaskDialog task={editing === "new" ? undefined : editing} people={people.data?.users ?? []} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}
