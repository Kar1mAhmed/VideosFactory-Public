// SQL of the tasks (tasks owns the tasks table, migration 0039): adding one, one by id, the open
// list (highest priority first) or the done list (most recently done first), the counts, changing
// one and removing one. The names and photos of the assignee and the creator are joined read-only;
// the creator is a person (users id) or a Claude session (api_tokens id, named after the person it
// works for, else "Claude (token name)").
import type { TaskListName, TaskPriority, TaskStatus } from "../../../../shared/contracts/tasks";
import { all, first, run } from "../../platform/db";

export interface TaskRow {
  id: string;
  title: string;
  description: string;
  priority: TaskPriority;
  status: TaskStatus;
  assignee_id: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  done_at: string | null;
  assignee_name: string | null;
  assignee_avatar_key: string | null;
  created_by_name: string;
  created_by_kind: "user" | "claude";
}

const SELECT = `SELECT t.*, a.name AS assignee_name, a.avatar_key AS assignee_avatar_key, COALESCE(c.name, CASE WHEN ct.id IS NOT NULL THEN COALESCE((SELECT name FROM users WHERE id = ct.owner_id), 'Claude (' || ct.name || ')') END, 'Former member') AS created_by_name,
    CASE WHEN ct.id IS NOT NULL THEN 'claude' ELSE 'user' END AS created_by_kind
  FROM tasks t LEFT JOIN users a ON a.id = t.assignee_id LEFT JOIN users c ON c.id = t.created_by LEFT JOIN api_tokens ct ON ct.id = t.created_by`;

const PRIORITY_ORDER = "CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END";

export const insertTask = (
  db: D1Database,
  t: { id: string; title: string; description: string; priority: TaskPriority; assigneeId: string | null; createdBy: string; at: string },
) =>
  run(
    db,
    "INSERT INTO tasks (id, title, description, priority, status, assignee_id, created_by, created_at, updated_at) VALUES (?, ?, ?, ?, 'todo', ?, ?, ?, ?)",
    t.id,
    t.title,
    t.description,
    t.priority,
    t.assigneeId,
    t.createdBy,
    t.at,
    t.at,
  );

export const findTaskRow = (db: D1Database, id: string) => first<TaskRow>(db, `${SELECT} WHERE t.id = ?`, id);

export function listTaskRows(db: D1Database, list: TaskListName, doneLimit: number): Promise<TaskRow[]> {
  if (list === "done") return all<TaskRow>(db, `${SELECT} WHERE t.status = 'done' ORDER BY t.done_at DESC LIMIT ?`, doneLimit);
  return all<TaskRow>(db, `${SELECT} WHERE t.status IN ('todo', 'doing') ORDER BY ${PRIORITY_ORDER}, t.created_at ASC`);
}

export async function countTaskRows(db: D1Database): Promise<{ open: number; done: number }> {
  const rows = await all<{ status: TaskStatus; n: number }>(db, "SELECT status, COUNT(*) AS n FROM tasks GROUP BY status");
  const n = (s: TaskStatus) => rows.find((r) => r.status === s)?.n ?? 0;
  return { open: n("todo") + n("doing"), done: n("done") };
}

/** How many open tasks are assigned to one person (idx_tasks_assignee). */
export const countOpenAssigned = async (db: D1Database, userId: string): Promise<number> =>
  (await first<{ n: number }>(db, "SELECT COUNT(*) AS n FROM tasks WHERE assignee_id = ? AND status IN ('todo', 'doing')", userId))?.n ?? 0;

export const updateTaskRow = (
  db: D1Database,
  t: {
    id: string;
    title: string;
    description: string;
    priority: TaskPriority;
    status: TaskStatus;
    assigneeId: string | null;
    doneAt: string | null;
    at: string;
  },
) =>
  run(
    db,
    "UPDATE tasks SET title = ?, description = ?, priority = ?, status = ?, assignee_id = ?, done_at = ?, updated_at = ? WHERE id = ?",
    t.title,
    t.description,
    t.priority,
    t.status,
    t.assigneeId,
    t.doneAt,
    t.at,
    t.id,
  );

export const deleteTaskRow = (db: D1Database, id: string) => run(db, "DELETE FROM tasks WHERE id = ?", id);
