// Pure rules of the tasks: what a task may hold, which list is asked for and who may delete a task.
import type { UserRole } from "../../../../shared/contracts/auth";
import {
  TASK_DESCRIPTION_MAX,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TITLE_MAX,
  type TaskListName,
  type TaskPriority,
  type TaskStatus,
} from "../../../../shared/contracts/tasks";
import { fail } from "../../platform/errors";

/** The trimmed title, or a 400. */
export function taskTitle(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) throw fail(400, "Give the task a title.");
  if (s.length > TASK_TITLE_MAX) throw fail(400, `The title is at most ${TASK_TITLE_MAX} characters; put the rest in the description.`);
  return s;
}

/** The trimmed description ("" when none), or a 400. */
export function taskDescription(v: unknown): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (s.length > TASK_DESCRIPTION_MAX) throw fail(400, `The description is at most ${TASK_DESCRIPTION_MAX.toLocaleString("en")} characters.`);
  return s;
}

/** high, medium or low; medium when none is given. */
export function taskPriority(v: unknown): TaskPriority {
  if (v === undefined || v === null || v === "") return "medium";
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!(TASK_PRIORITIES as readonly string[]).includes(s)) throw fail(400, `The priority is one of ${TASK_PRIORITIES.join(", ")}.`);
  return s as TaskPriority;
}

export function taskStatus(v: unknown): TaskStatus {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!(TASK_STATUSES as readonly string[]).includes(s)) throw fail(400, `The status is one of ${TASK_STATUSES.join(", ")}.`);
  return s as TaskStatus;
}

/** open (the default) or done. */
export function taskList(v: unknown): TaskListName {
  if (v === undefined || v === null || v === "" || v === "open") return "open";
  if (v === "done") return "done";
  throw fail(400, "The list is open or done.");
}

/** A user id to assign, or null for nobody ("" and null both mean nobody). */
export function taskAssigneeId(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || v.length > 60) throw fail(400, "The assignee is a person's id, or null for nobody.");
  return v.trim();
}

/** When a task was done: set on the move to done, kept while it stays done, cleared when reopened. */
export const doneAtAfter = (before: { status: TaskStatus; done_at: string | null }, status: TaskStatus, at: string): string | null =>
  status !== "done" ? null : before.status === "done" ? before.done_at : at;

/** A person may delete what they created; an admin may delete any task. */
export const mayDeleteTask = (by: { id: string; role: UserRole }, task: { created_by: string }): boolean => by.role === "admin" || task.created_by === by.id;
