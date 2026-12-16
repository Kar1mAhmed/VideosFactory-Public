// Tasks: a simple team to-do list, for people (the dashboard) and Claude sessions (MCP). Listing open
// or done tasks, adding one, changing it (title, description, priority, status, assignee) and
// deleting it. Anyone signed in, and any Claude session, may add and change a task; the one who
// created it, or an admin, may delete it.
import type { UserRole } from "../../../../shared/contracts/auth";
import { TASK_DONE_LIMIT, type TaskListName } from "../../../../shared/contracts/tasks";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { findActiveUser, findUser, listActiveUsers } from "../auth";
import { findTokenCreator } from "../settings";
import { type TaskRow, countOpenAssigned, countTaskRows, deleteTaskRow, findTaskRow, insertTask, listTaskRows, updateTaskRow } from "./tasks.repo";
import { doneAtAfter, mayDeleteTask, taskAssigneeId, taskDescription, taskList, taskPriority, taskStatus, taskTitle } from "./tasks.rules";

export type { TaskRow } from "./tasks.repo";

export async function listTasks(env: Env, listInput: unknown): Promise<{ list: TaskListName; rows: TaskRow[]; counts: { open: number; done: number } }> {
  const list = taskList(listInput);
  const [rows, counts] = await Promise.all([listTaskRows(env.DB, list, TASK_DONE_LIMIT), countTaskRows(env.DB)]);
  return { list, rows, counts };
}

/** How many open tasks are assigned to this person: the sidebar's number. */
export const myOpenTaskCount = (env: Env, userId: string): Promise<number> => countOpenAssigned(env.DB, userId);

/** The assignee's id once checked to be an active person, or null for nobody. */
async function checkedAssignee(env: Env, v: unknown): Promise<string | null> {
  const id = taskAssigneeId(v);
  if (id && !(await findActiveUser(env, id))) throw fail(400, "That person is not in the team (or was deactivated); pick someone else.");
  return id;
}

/** The person an actor is: a person themself, or the person a Claude session works for (null when none). */
export async function taskPersonOf(env: Env, actor: Actor): Promise<string | null> {
  if (!actor.id) return null;
  if (actor.kind !== "claude") return actor.id;
  const creator = await findTokenCreator(env, actor.id);
  return creator && (await findActiveUser(env, creator)) ? creator : null;
}

/**
 * Who a task is for, from a name or id (list_team), "me" (the person the actor is or works for), or
 * "nobody" / "" for nobody. Returns a users id, or null for nobody; a 400 when no one or several match.
 */
export async function resolveAssignee(env: Env, ref: unknown, actor: Actor): Promise<string | null> {
  const s = typeof ref === "string" ? ref.trim() : "";
  if (!s || s.toLowerCase() === "nobody") return null;
  if (s.toLowerCase() === "me") {
    const me = await taskPersonOf(env, actor);
    if (!me) throw fail(400, 'This session works for no one, so there is no "me"; name the person (list_team).');
    return me;
  }
  const people = await listActiveUsers(env);
  const byId = people.find((p) => p.id === s);
  if (byId) return byId.id;
  const named = people.filter((p) => p.name.toLowerCase() === s.toLowerCase());
  const matches = named.length ? named : people.filter((p) => p.name.toLowerCase().includes(s.toLowerCase()));
  if (matches.length === 1) return matches[0].id;
  if (!matches.length) throw fail(400, `No active person is called "${s}"; use a name or id from list_team.`);
  throw fail(400, `Several people match "${s}" (${matches.map((p) => p.name).join(", ")}); use the id from list_team.`);
}

async function mustFind(env: Env, idInput: unknown): Promise<TaskRow> {
  const id = text(idInput, 60);
  const row = id ? await findTaskRow(env.DB, id) : null;
  if (!row) throw fail(404, "No such task. It may have been deleted; reload the page.");
  return row;
}

export async function addTask(
  env: Env,
  input: { title: unknown; description?: unknown; priority?: unknown; assigneeId?: unknown },
  by: { id: string },
): Promise<TaskRow> {
  const id = newId("task");
  await insertTask(env.DB, {
    id,
    title: taskTitle(input.title),
    description: taskDescription(input.description),
    priority: taskPriority(input.priority),
    assigneeId: await checkedAssignee(env, input.assigneeId),
    createdBy: by.id,
    at: now(),
  });
  const row = await findTaskRow(env.DB, id);
  if (!row) throw fail(500, "The task was not saved; try again.");
  return row;
}

/** Changes only the fields that are sent (`assigneeId: null` unassigns). */
export async function findTask(env: Env, idInput: unknown): Promise<TaskRow> {
  return mustFind(env, idInput);
}

export async function updateTask(
  env: Env,
  idInput: unknown,
  input: { title?: unknown; description?: unknown; priority?: unknown; status?: unknown; assigneeId?: unknown },
): Promise<TaskRow> {
  const row = await mustFind(env, idInput);
  const status = input.status === undefined ? row.status : taskStatus(input.status);
  const at = now();
  await updateTaskRow(env.DB, {
    id: row.id,
    title: input.title === undefined ? row.title : taskTitle(input.title),
    description: input.description === undefined ? row.description : taskDescription(input.description),
    priority: input.priority === undefined ? row.priority : taskPriority(input.priority),
    status,
    assigneeId: input.assigneeId === undefined ? row.assignee_id : await checkedAssignee(env, input.assigneeId),
    doneAt: doneAtAfter(row, status, at),
    at,
  });
  return (await findTaskRow(env.DB, row.id)) ?? row;
}

/** Deletes a task: one's own, or any for an admin. */
export async function deleteTask(env: Env, idInput: unknown, by: { id: string; role: UserRole }): Promise<void> {
  const row = await mustFind(env, idInput);
  if (!mayDeleteTask(by, row)) throw fail(403, "Only the person who created a task, or an admin, can delete it.");
  await deleteTaskRow(env.DB, row.id);
}

/**
 * Deletes a task for an actor (a Claude session through MCP): the tasks it created itself, or any task
 * when the person it is or works for is an active admin.
 */
export async function deleteTaskAs(env: Env, idInput: unknown, actor: Actor): Promise<void> {
  if (!actor.id) throw fail(403, "Sign in to delete tasks.");
  const person = await taskPersonOf(env, actor);
  const user = person ? await findUser(env, person) : null;
  const admin = user?.role === "admin" && user.is_active === 1;
  await deleteTask(env, idInput, { id: actor.id, role: admin ? "admin" : "member" });
}
