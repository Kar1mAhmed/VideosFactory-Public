// HTTP routes of tasks: the open or done list (?list=open|done), the reader's open count (the
// sidebar's number), adding a task, changing one (any
// field, only what is sent) and deleting one (one's own, or any for an admin).
import { Hono } from "hono";
import type { OkResponse } from "../../../../shared/contracts/common";
import type { MyTasksView, TaskResultView, TasksView } from "../../../../shared/contracts/tasks";
import type { AppEnv } from "../../platform/env";
import { readJson } from "../../platform/http";
import { addTask, deleteTask, listTasks, myOpenTaskCount, updateTask } from "./tasks.service";
import { taskView } from "./tasks.view";

export const routes = new Hono<AppEnv>();

routes.get("/tasks", async (c) => {
  const user = c.get("user");
  const r = await listTasks(c.env, c.req.query("list"));
  return c.json({ list: r.list, tasks: r.rows.map((t) => taskView(t, user)), counts: r.counts } satisfies TasksView);
});

routes.get("/tasks/mine", async (c) => {
  return c.json({ open: await myOpenTaskCount(c.env, c.get("user").id) } satisfies MyTasksView);
});

routes.post("/tasks", async (c) => {
  const user = c.get("user");
  const b = await readJson(c);
  const row = await addTask(c.env, { title: b.title, description: b.description, priority: b.priority, assigneeId: b.assigneeId }, user);
  return c.json({ task: taskView(row, user) } satisfies TaskResultView);
});

routes.patch("/tasks/:id", async (c) => {
  const b = await readJson(c);
  const row = await updateTask(c.env, c.req.param("id"), {
    title: b.title,
    description: b.description,
    priority: b.priority,
    status: b.status,
    assigneeId: b.assigneeId,
  });
  return c.json({ task: taskView(row, c.get("user")) } satisfies TaskResultView);
});

routes.delete("/tasks/:id", async (c) => {
  await deleteTask(c.env, c.req.param("id"), c.get("user"));
  return c.json({ ok: true } satisfies OkResponse);
});
