// What the tasks (/api/tasks) send and take: a simple team to-do list with a priority, a status and
// an assignee. Pure types and constants, shared by the Worker and the web.

/** Highest first: the order the open list is sorted in. */
export const TASK_PRIORITIES = ["high", "medium", "low"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const TASK_STATUSES = ["todo", "doing", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Which list: open (to do and in progress) or done. */
export type TaskListName = "open" | "done";

export const TASK_TITLE_MAX = 200;
export const TASK_DESCRIPTION_MAX = 5000;

/** The done list shows this many, most recently done first. */
export const TASK_DONE_LIMIT = 200;

export interface TaskPersonView {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface TaskView {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  /** Who does it, or null when nobody is assigned. */
  assignee: TaskPersonView | null;
  /** A person, or a Claude session (named after the person it works for). */
  createdBy: { id: string; name: string; kind: "user" | "claude" };
  createdAt: string;
  updatedAt: string;
  doneAt: string | null;
  /** The reader created it, or is an admin. */
  canDelete: boolean;
}

/** GET /api/tasks?list=open|done: open is highest priority first, done is most recently done first. */
export interface TasksView {
  list: TaskListName;
  tasks: TaskView[];
  /** How many are open and done, for the tab counts. */
  counts: { open: number; done: number };
}

export interface NewTaskInput {
  title: string;
  description?: string;
  priority?: TaskPriority;
  /** A user id, or null for nobody. */
  assigneeId?: string | null;
}

/** PATCH /api/tasks/:id: only what is sent changes. */
export interface TaskUpdateInput {
  title?: string;
  description?: string;
  priority?: TaskPriority;
  status?: TaskStatus;
  assigneeId?: string | null;
}

/** GET /api/tasks/mine: how many open tasks (to do or in progress) are assigned to the reader, for the sidebar. */
export interface MyTasksView {
  open: number;
}

export interface TaskResultView {
  task: TaskView;
}
