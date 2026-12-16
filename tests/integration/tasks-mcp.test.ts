// The MCP side of tasks: a Claude session lists, opens, adds, changes and deletes tasks like the
// team does on the Tasks page. "me" is the person the session works for (the admin who made the token).
import { beforeAll, describe, expect, it } from "vitest";
import { ADMIN, MEMBER, signIn } from "../helpers/auth";
import { apiOk, arr, obj, str } from "../helpers/http";
import { idsIn, mcpCall, mcpOk } from "../helpers/mcp";

let member = "";

beforeAll(async () => {
  member = await signIn("member");
});

describe("tasks through MCP", () => {
  it("adds a task for a person by name, lists, opens and finishes it", async () => {
    const added = await mcpOk("add_task", { title: "Build carousels", description: "API, MCP and pages.", priority: "high", assignee: MEMBER.name });
    expect(added).toContain(`for ${MEMBER.name}`);
    const [id] = idsIn(added, "task");
    expect(id).toBeTruthy();

    const open = await mcpOk("list_tasks", {});
    expect(open).toContain("**Build carousels** · High · To do");
    expect(await mcpOk("list_tasks", { assignee: MEMBER.name })).toContain(id);

    const got = await mcpOk("get_task", { task: id });
    expect(got).toContain("# Build carousels");
    expect(got).toContain("API, MCP and pages.");
    expect(got).toContain("(Claude)");

    // The site shows it too, created by the session (its token works for no one here).
    const web = await apiOk("GET", "/api/tasks", { cookie: member });
    const t = obj(
      arr(web.tasks)
        .map(obj)
        .find((x) => x.id === id),
    );
    expect(obj(t.createdBy)).toMatchObject({ name: "Claude (Test session)", kind: "claude" });

    expect(await mcpOk("update_task", { task: id, status: "doing", assignee: "me" })).toContain(`In progress · for ${ADMIN.name}`);
    expect(await mcpOk("list_tasks", { mine: true })).toContain(id);
    expect(await mcpOk("update_task", { task: id, status: "done" })).toContain("Done");
    expect(await mcpOk("list_tasks", { list: "done" })).toContain(id);
    expect(await mcpOk("list_tasks", {})).not.toContain(id);
  });

  it("refuses unknown people and bad values", async () => {
    expect((await mcpCall("add_task", { title: "x", assignee: "Nobody Here" })).isError).toBe(true);
    expect((await mcpCall("add_task", { title: " " })).isError).toBe(true);
    expect((await mcpCall("get_task", { task: "task_missing" })).isError).toBe(true);
  });

  it("deletes its own tasks, and anyone's when the person it works for is an admin", async () => {
    const own = idsIn(await mcpOk("add_task", { title: "Mistake" }), "task")[0];
    const theirs = obj((await apiOk("POST", "/api/tasks", { cookie: member, body: { title: "A person's task" } })).task);
    expect(await mcpOk("delete_task", { task: str(theirs.id) })).toContain("Deleted");
    expect((await mcpCall("get_task", { task: str(theirs.id) })).isError).toBe(true);
    expect(await mcpOk("delete_task", { task: own })).toContain("Deleted");
    expect((await mcpCall("get_task", { task: own })).isError).toBe(true);
  });
});
