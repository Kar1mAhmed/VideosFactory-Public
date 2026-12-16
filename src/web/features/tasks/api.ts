// The tasks feature's calls: the open or done list, adding a task, changing one, deleting one.
import type { OkView } from "../../../../shared/contracts/auth";
import type { MyTasksView, NewTaskInput, TaskListName, TaskResultView, TaskUpdateInput, TasksView } from "../../../../shared/contracts/tasks";
import { request } from "../../lib/http";

export const TASKS_KEY = "/tasks";

/** The list's key (and path): open or done. */
export const tasksKey = (list: TaskListName) => `${TASKS_KEY}?list=${list}`;

/** The sidebar's number; under TASKS_KEY, so every task change refreshes it. */
export const MY_TASKS_KEY = `${TASKS_KEY}/mine`;
export const myTasks = () => request<MyTasksView>("GET", MY_TASKS_KEY);

export const listTasks = (key: string) => request<TasksView>("GET", key);
export const createTask = (input: NewTaskInput) => request<TaskResultView>("POST", TASKS_KEY, input).then((r) => r.task);
export const updateTask = (id: string, input: TaskUpdateInput) =>
  request<TaskResultView>("PATCH", `${TASKS_KEY}/${encodeURIComponent(id)}`, input).then((r) => r.task);
export const deleteTask = (id: string) => request<OkView>("DELETE", `${TASKS_KEY}/${encodeURIComponent(id)}`);
