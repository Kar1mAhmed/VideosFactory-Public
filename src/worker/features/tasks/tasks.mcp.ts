// MCP tools of tasks: the team's to-do list, which Claude sessions read and work through like the
// people do: list, open, add, change (status, priority, assignee, text) and delete tasks.
// Listed in mcp/registry.ts.
import { TASK_DESCRIPTION_MAX, TASK_PRIORITIES, TASK_STATUSES, TASK_TITLE_MAX } from "../../../../shared/contracts/tasks";
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import { type TaskRow, addTask, deleteTaskAs, findTask, listTasks, resolveAssignee, taskPersonOf, updateTask } from "./tasks.service";

const PRIORITY: Record<string, string> = { high: "High", medium: "Medium", low: "Low" };
const STATUS: Record<string, string> = { todo: "To do", doing: "In progress", done: "Done" };

const day = (iso: string) => iso.slice(0, 10);

const line = (t: TaskRow) =>
  `- \`${t.id}\` **${t.title}** · ${PRIORITY[t.priority]} · ${STATUS[t.status]} · ${t.assignee_name ? `for ${t.assignee_name}` : "unassigned"}${
    t.status === "done" && t.done_at ? ` · done ${day(t.done_at)}` : ""
  }`;

const full = (t: TaskRow) =>
  [
    `# ${t.title}`,
    "",
    `- Id: \`${t.id}\``,
    `- Priority: **${PRIORITY[t.priority]}**`,
    `- Status: **${STATUS[t.status]}**${t.done_at ? ` (done ${day(t.done_at)})` : ""}`,
    `- Assigned to: ${t.assignee_name ? `${t.assignee_name} (\`${t.assignee_id}\`)` : "nobody"}`,
    `- Created by ${t.created_by_name}${t.created_by_kind === "claude" ? " (Claude)" : ""} on ${day(t.created_at)}; last changed ${day(t.updated_at)}`,
    "",
    t.description ? `## Description\n\n${t.description}` : "No description.",
  ].join("\n");

const ASSIGNEE = S('Who does it: a name or id from list_team, "me" for the person you work for, or "nobody".');

export const listTasksTool: Tool = {
  name: "list_tasks",
  description:
    "List the team's tasks (the Tasks page): open ones (to do and in progress) highest priority first, or done ones most recently done first. Filter by who they are assigned to (`mine` for the person you work for) or priority. Open one with get_task.",
  inputSchema: obj({
    list: { type: "string", enum: ["open", "done"], description: "open (default) or done." },
    mine: { type: "boolean", description: "Only the tasks assigned to the person you work for." },
    assignee: S('Only the tasks of this person (a name or id from list_team), or "nobody" for unassigned ones.'),
    priority: { type: "string", enum: [...TASK_PRIORITIES], description: "Only this priority." },
  }),
  run: async (env, a, actor) => {
    const r = await listTasks(env, a.list);
    let rows = r.rows;
    if (a.mine === true) {
      const me = await taskPersonOf(env, actor);
      if (!me) throw fail(400, "This session works for no one, so it has no tasks of its own; pass assignee instead.");
      rows = rows.filter((t) => t.assignee_id === me);
    } else if (typeof a.assignee === "string" && a.assignee.trim()) {
      const who = await resolveAssignee(env, a.assignee, actor);
      rows = rows.filter((t) => t.assignee_id === who);
    }
    if (typeof a.priority === "string" && a.priority) rows = rows.filter((t) => t.priority === a.priority);
    const head = `${r.counts.open} open, ${r.counts.done} done. Showing ${rows.length} ${r.list}${rows.length === r.rows.length ? "" : " (filtered)"}:`;
    return rows.length ? `${head}\n\n${rows.map(line).join("\n")}` : `${head}\n\nNo tasks.`;
  },
};

export const getTaskTool: Tool = {
  name: "get_task",
  description: "Open one task: its title, full description, priority, status, who it is assigned to and who created it.",
  inputSchema: obj({ task: S("The task id (task_…) from list_tasks.") }, ["task"]),
  run: async (env, a) => full(await findTask(env, a.task)),
};

export const addTaskTool: Tool = {
  name: "add_task",
  description:
    "Add a task to the team's to-do list. Give it a clear title, the details in the description (Markdown), a priority and, when known, who does it. It starts as to do. Do not add one the team already has: check list_tasks first.",
  inputSchema: obj(
    {
      title: S(`What needs doing, at most ${TASK_TITLE_MAX} characters.`),
      description: S(`Details, steps, links, done-when; Markdown, at most ${TASK_DESCRIPTION_MAX} characters.`),
      priority: { type: "string", enum: [...TASK_PRIORITIES], description: "high, medium (default) or low." },
      assignee: ASSIGNEE,
    },
    ["title"],
  ),
  run: async (env, a, actor) => {
    if (!actor.id) throw fail(403, "Sign in to add tasks.");
    const assigneeId = await resolveAssignee(env, a.assignee, actor);
    const t = await addTask(env, { title: a.title, description: a.description, priority: a.priority, assigneeId }, { id: actor.id });
    return `Added task \`${t.id}\` **${t.title}** (${PRIORITY[t.priority]}, ${t.assignee_name ? `for ${t.assignee_name}` : "unassigned"}).`;
  },
};

export const updateTaskTool: Tool = {
  name: "update_task",
  description:
    "Change a task: only what you pass changes. Set status to doing when you start it and done when it is finished (todo reopens it). Change the priority, reassign it, or rewrite the title or description.",
  inputSchema: obj(
    {
      task: S("The task id (task_…)."),
      status: { type: "string", enum: [...TASK_STATUSES], description: "todo, doing (in progress) or done." },
      priority: { type: "string", enum: [...TASK_PRIORITIES], description: "high, medium or low." },
      assignee: ASSIGNEE,
      title: S(`A new title, at most ${TASK_TITLE_MAX} characters.`),
      description: S("The whole new description (it replaces the old one)."),
    },
    ["task"],
  ),
  run: async (env, a, actor) => {
    const assigneeId = a.assignee === undefined ? undefined : await resolveAssignee(env, a.assignee, actor);
    const t = await updateTask(env, a.task, { title: a.title, description: a.description, priority: a.priority, status: a.status, assigneeId });
    return `Saved.\n\n${line(t)}`;
  },
};

export const deleteTaskTool: Tool = {
  name: "delete_task",
  description:
    "Delete a task for good. A task this session created, or, when the person you work for is an admin, any task. Only when the person asks, or the task was added by mistake; otherwise mark it done.",
  inputSchema: obj({ task: S("The task id (task_…).") }, ["task"]),
  run: async (env, a, actor) => {
    const t = await findTask(env, a.task);
    await deleteTaskAs(env, t.id, actor);
    return `Deleted task \`${t.id}\` **${text(t.title, 200)}**.`;
  },
};

export const taskTools: Tool[] = [listTasksTool, getTaskTool, addTaskTool, updateTaskTool, deleteTaskTool];
