// The task sheet: add or edit a task. On the left the title (large) and the description (Markdown,
// shown formatted with an editor a click away); on the right the status, priority and person, and
// who added it and when. Ctrl/Cmd+Enter saves; closing with unsaved changes asks first. Delete sits
// at the bottom left for the creator or an admin.
import { useState, type FormEvent, type KeyboardEvent } from "react";
import {
  TASK_DESCRIPTION_MAX,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TITLE_MAX,
  type TaskPriority,
  type TaskStatus,
  type TaskView,
} from "../../../../../shared/contracts/tasks";
import type { TeamUserView } from "../../../../../shared/contracts/team";
import { useAuth } from "../../auth";
import { useAction } from "../../../lib/hooks";
import { exactTime, when } from "../../../lib/format";
import { invalidate } from "../../../lib/query";
import { Avatar, Button, ClaudeAvatar, Input, MarkdownField, Modal, RadioGroup, Select, StatusChip, TextButton, useConfirm } from "../../../ui";
import { TASKS_KEY, createTask, deleteTask, updateTask } from "../api";
import { PRIORITY_WORDS, STATUS_WORDS } from "../labels";

export interface TaskDialogProps {
  /** The task to edit; none to add a new one. */
  task?: TaskView;
  people: TeamUserView[];
  onClose: () => void;
}

const choiceClass = (on: boolean) => `task-choice-opt${on ? " checked" : ""}`;

export function TaskDialog({ task, people, onClose }: TaskDialogProps) {
  const { user } = useAuth();
  const confirm = useConfirm();
  const start = {
    title: task?.title ?? "",
    description: task?.description ?? "",
    priority: task?.priority ?? ("medium" as TaskPriority),
    status: task?.status ?? ("todo" as TaskStatus),
    assigneeId: task?.assignee?.id ?? "",
  };
  const [v, setV] = useState(start);
  const set = <K extends keyof typeof start>(k: K, value: (typeof start)[K]) => setV((old) => ({ ...old, [k]: value }));
  const dirty = (Object.keys(start) as (keyof typeof start)[]).some((k) => v[k] !== start[k]);
  const ready = Boolean(v.title.trim()) && (!task || dirty);

  const done = () => {
    void invalidate(TASKS_KEY);
    onClose();
  };
  const save = useAction(
    () =>
      task
        ? updateTask(task.id, { title: v.title, description: v.description, priority: v.priority, status: v.status, assigneeId: v.assigneeId || null })
        : createTask({ title: v.title, description: v.description, priority: v.priority, assigneeId: v.assigneeId || null }),
    { success: task ? "Task saved" : "Task added", onSuccess: done },
  );
  const remove = useAction(() => deleteTask(task?.id ?? ""), { success: "Task deleted", onSuccess: done });

  const close = async () => {
    if (!dirty || (await confirm("Discard changes?", "What you changed in this task is not saved.", true))) onClose();
  };
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (ready && !save.pending) void save.run();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit();
  };
  const askDelete = async () => {
    if (task && (await confirm("Delete task", `“${task.title}” is removed for everyone.`, true))) void remove.run();
  };

  // A deactivated assignee still shows on an old task until someone picks another person.
  const active = people.filter((p) => p.is_active === 1);
  const options = [{ value: "", label: "Nobody" }, ...active.map((p) => ({ value: p.id, label: p.id === user.id ? `${p.name} (you)` : p.name }))];
  if (task?.assignee && !active.some((p) => p.id === task.assignee?.id)) options.push({ value: task.assignee.id, label: task.assignee.name });
  const assignee = people.find((p) => p.id === v.assigneeId) ?? (task?.assignee?.id === v.assigneeId ? task.assignee : null);
  const assigneePhoto = assignee ? ("avatarUrl" in assignee ? assignee.avatarUrl : null) : null;

  return (
    <Modal
      title={task ? "Task" : "New task"}
      size="lg"
      className="task-modal"
      onClose={() => void close()}
      footer={
        <>
          {task?.canDelete ? (
            <Button variant="danger" className="modal-foot-start" onClick={askDelete} pending={remove.pending}>
              Delete
            </Button>
          ) : (
            <span className="modal-foot-start" />
          )}
          <span className="small muted task-hint">Ctrl + Enter to save</span>
          <Button variant="ghost" onClick={() => void close()}>
            Cancel
          </Button>
          <Button type="submit" form="task-form" disabled={!ready} pending={save.pending}>
            {task ? "Save changes" : "Add task"}
          </Button>
        </>
      }
    >
      <form id="task-form" className="task-sheet" onSubmit={submit} onKeyDown={onKeyDown}>
        <div className="task-sheet-main">
          <Input
            className="task-title-input"
            value={v.title}
            onChange={(e) => set("title", e.target.value)}
            placeholder="Task title"
            aria-label="Title"
            maxLength={TASK_TITLE_MAX}
            autoFocus={!task}
          />
          <MarkdownField
            label="Description"
            value={v.description}
            onChange={(d) => set("description", d.slice(0, TASK_DESCRIPTION_MAX))}
            placeholder="Details, steps, links… Markdown works: **bold**, - lists, [links](https://…)"
            minHeight={220}
            empty="No description yet. Switch to Edit to add details."
          />
        </div>
        <aside className="task-sheet-side" aria-label="Task details">
          {task ? (
            <div className="task-prop">
              <span className="task-prop-label" id="task-status-label">
                Status
              </span>
              <RadioGroup
                labelledBy="task-status-label"
                className="task-choice"
                optionClassName={choiceClass}
                value={v.status}
                onChange={(s) => set("status", s)}
                options={TASK_STATUSES.map((s) => ({
                  value: s,
                  label: STATUS_WORDS[s].label,
                  children: <StatusChip tone={STATUS_WORDS[s].tone}>{STATUS_WORDS[s].label}</StatusChip>,
                }))}
              />
            </div>
          ) : null}
          <div className="task-prop">
            <span className="task-prop-label" id="task-priority-label">
              Priority
            </span>
            <RadioGroup
              labelledBy="task-priority-label"
              className="task-choice"
              optionClassName={choiceClass}
              value={v.priority}
              onChange={(p) => set("priority", p)}
              options={TASK_PRIORITIES.map((p) => ({
                value: p,
                label: PRIORITY_WORDS[p].label,
                children: <StatusChip tone={PRIORITY_WORDS[p].tone}>{PRIORITY_WORDS[p].label}</StatusChip>,
              }))}
            />
          </div>
          <div className="task-prop">
            <label className="task-prop-label" htmlFor="task-assignee">
              Assigned to
            </label>
            <div className="task-assignee">
              {assignee ? (
                <Avatar name={assignee.name} src={assigneePhoto} size="sm" decorative />
              ) : (
                <span className="task-assignee-empty" aria-hidden="true" />
              )}
              <Select id="task-assignee" size="sm" value={v.assigneeId} onChange={(e) => set("assigneeId", e.target.value)} options={options} />
            </div>
            {v.assigneeId !== user.id ? (
              <TextButton className="small" onClick={() => set("assigneeId", user.id)}>
                Assign to me
              </TextButton>
            ) : null}
          </div>
          {task ? (
            <dl className="task-facts small">
              <div>
                <dt>Added by</dt>
                <dd>
                  {task.createdBy.kind === "claude" ? <ClaudeAvatar size="xs" decorative /> : null}
                  {task.createdBy.kind === "claude" && !task.createdBy.name.startsWith("Claude") ? `Claude for ${task.createdBy.name}` : task.createdBy.name}
                </dd>
              </div>
              <div>
                <dt>Added</dt>
                <dd title={exactTime(task.createdAt)}>{when(task.createdAt)}</dd>
              </div>
              <div>
                <dt>Changed</dt>
                <dd title={exactTime(task.updatedAt)}>{when(task.updatedAt)}</dd>
              </div>
              {task.doneAt ? (
                <div>
                  <dt>Done</dt>
                  <dd title={exactTime(task.doneAt)}>{when(task.doneAt)}</dd>
                </div>
              ) : null}
            </dl>
          ) : null}
        </aside>
      </form>
    </Modal>
  );
}
