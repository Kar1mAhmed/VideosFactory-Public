// What the tasks send out. The types are in shared/contracts/tasks.ts.
import type { UserRole } from "../../../../shared/contracts/auth";
import type { TaskView } from "../../../../shared/contracts/tasks";
import { avatarUrl } from "../auth";
import type { TaskRow } from "./tasks.service";
import { mayDeleteTask } from "./tasks.rules";

export const taskView = (r: TaskRow, viewer: { id: string; role: UserRole }): TaskView => ({
  id: r.id,
  title: r.title,
  description: r.description,
  priority: r.priority,
  status: r.status,
  assignee: r.assignee_id
    ? { id: r.assignee_id, name: r.assignee_name ?? "Former member", avatarUrl: r.assignee_name ? avatarUrl(r.assignee_id, r.assignee_avatar_key) : null }
    : null,
  createdBy: { id: r.created_by, name: r.created_by_name, kind: r.created_by_kind },
  createdAt: r.created_at,
  updatedAt: r.updated_at,
  doneAt: r.done_at,
  canDelete: mayDeleteTask(viewer, r),
});
