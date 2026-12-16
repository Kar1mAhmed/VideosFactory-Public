// One task in the list: a tick that finishes it at once (and reopens it), the title with a preview
// of the description (a click opens the task), its priority and person (the section says the status), and a "More" menu
// for quick changes: start, priority, assign to me, delete.
import type { TaskPriority, TaskStatus, TaskUpdateInput, TaskView, TasksView } from "../../../../../shared/contracts/tasks";
import { useAuth } from "../../auth";
import { useAction } from "../../../lib/hooks";
import { invalidate, optimisticUpdate } from "../../../lib/query";
import { when } from "../../../lib/format";
import { Avatar, Checkbox, Icon, Menu, Pressable, StatusChip, useConfirm, type MenuItem } from "../../../ui";
import { TASKS_KEY, deleteTask, updateTask } from "../api";
import { descriptionPreview } from "../filters";
import { PRIORITY_WORDS } from "../labels";

export interface TaskRowProps {
  task: TaskView;
  /** The list's query key, changed at once while a change is saved. */
  listKey: string;
  onOpen: () => void;
}

const TOAST: Partial<Record<TaskStatus, string>> = { done: "Task done", doing: "Task started", todo: "Task moved to To do" };

export function TaskRow({ task, listKey, onOpen }: TaskRowProps) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const isDone = task.status === "done";
  const change = useAction(
    (input: TaskUpdateInput) =>
      optimisticUpdate<TasksView, TaskView>(
        listKey,
        (old) => (old ? { ...old, tasks: old.tasks.map((t) => (t.id === task.id ? { ...t, ...patchOf(input) } : t)) } : old) as TasksView,
        () => updateTask(task.id, input),
      ),
    {
      success: (t) => (t.status !== task.status ? (TOAST[t.status] ?? "Task saved") : "Task saved"),
      onSuccess: () => void invalidate(TASKS_KEY),
    },
  );
  const remove = useAction(() => deleteTask(task.id), { success: "Task deleted", onSuccess: () => void invalidate(TASKS_KEY) });
  const askDelete = async () => {
    if (await confirm("Delete task", `“${task.title}” is removed for everyone.`, true)) void remove.run();
  };

  const setPriority = (p: TaskPriority): MenuItem => ({
    label: `${PRIORITY_WORDS[p].label} priority`,
    checked: task.priority === p,
    onSelect: () => (task.priority === p ? undefined : void change.run({ priority: p })),
  });
  const items: MenuItem[] = isDone
    ? [{ label: "Reopen", onSelect: () => void change.run({ status: "todo" }) }]
    : [
        task.status === "todo"
          ? { label: "Start (In progress)", onSelect: () => void change.run({ status: "doing" }) }
          : { label: "Move back to To do", onSelect: () => void change.run({ status: "todo" }) },
        setPriority("high"),
        setPriority("medium"),
        setPriority("low"),
        task.assignee?.id === user.id
          ? { label: "Unassign me", onSelect: () => void change.run({ assigneeId: null }) }
          : { label: "Assign to me", onSelect: () => void change.run({ assigneeId: user.id }) },
      ];
  items.push({ label: "Open…", onSelect: onOpen });
  if (task.canDelete) items.push({ label: "Delete", tone: "danger", onSelect: () => void askDelete() });

  const preview = descriptionPreview(task.description);
  return (
    <div role="listitem" className={`task-row${isDone ? " is-done" : ""}`}>
      <Checkbox
        checked={isDone}
        onChange={() => void change.run({ status: isDone ? "todo" : "done" })}
        aria-label={isDone ? `Reopen ${task.title}` : `Mark ${task.title} done`}
      />
      <Pressable className="task-row-main" onClick={onOpen}>
        <span className="task-row-title">{task.title}</span>
        {isDone ? (
          <span className="task-row-desc">Done {task.doneAt ? when(task.doneAt) : ""}</span>
        ) : preview ? (
          <span className="task-row-desc">{preview}</span>
        ) : null}
      </Pressable>
      <div className="task-row-meta">
        {!isDone ? (
          <span className="task-row-priority">
            <StatusChip tone={PRIORITY_WORDS[task.priority].tone}>{PRIORITY_WORDS[task.priority].label}</StatusChip>
          </span>
        ) : null}
        {task.assignee ? (
          <span className="task-row-person" title={`Assigned to ${task.assignee.name}`}>
            <Avatar name={task.assignee.name} src={task.assignee.avatarUrl} size="xs" decorative />
            <span className="small">{task.assignee.id === user.id ? "You" : task.assignee.name}</span>
          </span>
        ) : (
          <span className="task-row-person small muted">Unassigned</span>
        )}
        <Menu
          className="task-row-menu"
          label={<Icon name="more" size={18} strokeWidth={3} />}
          ariaLabel={`More actions for ${task.title}`}
          pending={change.pending || remove.pending}
          items={items}
        />
      </div>
    </div>
  );
}

/** What a change looks like on the row before the server answers. */
function patchOf(input: TaskUpdateInput): Partial<TaskView> {
  const p: Partial<TaskView> = {};
  if (input.status) p.status = input.status;
  if (input.priority) p.priority = input.priority;
  if (input.status === "done") p.doneAt = new Date().toISOString();
  if (input.assigneeId === null) p.assignee = null;
  return p;
}
