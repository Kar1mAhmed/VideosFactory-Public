// Tasks: anyone signed in adds a task with a priority and an assignee, changes any field, moves it
// to done and back, lists open (highest priority first) or done, and deletes their own (an admin any).
import { beforeAll, describe, expect, it } from "vitest";
import { MEMBER, signIn } from "../helpers/auth";
import { api, apiOk, arr, obj, str, type JsonObject, type JsonValue } from "../helpers/http";

let admin = "";
let member = "";
let memberId = "";

beforeAll(async () => {
  admin = await signIn("admin");
  member = await signIn("member");
  const users = arr((await apiOk("GET", "/api/users", { cookie: admin })).users).map(obj);
  memberId = str(users.find((u) => u.email === MEMBER.email)?.id);
});

const add = async (cookie: string, body: JsonObject) => obj((await apiOk("POST", "/api/tasks", { cookie, body })).task);
const patch = async (cookie: string, id: JsonValue | undefined, body: JsonObject) =>
  obj((await apiOk("PATCH", `/api/tasks/${str(id)}`, { cookie, body })).task);
const list = async (cookie: string, which = "open") => apiOk("GET", `/api/tasks?list=${which}`, { cookie });

describe("tasks", () => {
  it("needs a session", async () => {
    expect((await api("GET", "/api/tasks")).status).toBe(401);
    expect((await api("POST", "/api/tasks", { body: { title: "x" } })).status).toBe(401);
  });

  it("adds tasks and lists the open ones highest priority first", async () => {
    const t = await add(admin, { title: "  Write the hook  ", description: "For the cat video", priority: "high", assigneeId: memberId });
    expect(t).toMatchObject({
      title: "Write the hook",
      description: "For the cat video",
      priority: "high",
      status: "todo",
      assignee: { id: memberId, name: MEMBER.name },
      doneAt: null,
      canDelete: true,
    });
    const low = await add(member, { title: "Tidy sounds", priority: "low" });
    expect(low.assignee).toBeNull();
    const mid = await add(member, { title: "Pick music" });
    expect(mid.priority).toBe("medium");

    const open = await list(member);
    const titles = arr(open.tasks).map((x) => obj(x).title);
    expect(titles.indexOf("Write the hook")).toBeLessThan(titles.indexOf("Pick music"));
    expect(titles.indexOf("Pick music")).toBeLessThan(titles.indexOf("Tidy sounds"));
    // canDelete is the reader's: the member did not create the high one.
    expect(obj(arr(open.tasks).find((x) => obj(x).title === "Write the hook")).canDelete).toBe(false);
  });

  it("changes only what is sent, and moves a task to done and back", async () => {
    const t = await add(member, { title: "Render", priority: "low", assigneeId: memberId });
    const moved = await patch(member, t.id, { status: "doing", priority: "high" });
    expect(moved).toMatchObject({ title: "Render", status: "doing", priority: "high", assignee: { id: memberId } });

    const done = await patch(admin, t.id, { status: "done", assigneeId: null });
    expect(done.assignee).toBeNull();
    expect(typeof done.doneAt).toBe("string");
    const doneList = await list(member, "done");
    expect(arr(doneList.tasks).map((x) => obj(x).id)).toContain(t.id);
    expect(arr((await list(member)).tasks).map((x) => obj(x).id)).not.toContain(t.id);
    expect(obj(doneList.counts).done).toBeGreaterThanOrEqual(1);

    const reopened = await patch(member, t.id, { status: "todo" });
    expect(reopened.doneAt).toBeNull();
  });

  it("refuses bad input", async () => {
    const bad = async (body: JsonObject) => (await api("POST", "/api/tasks", { cookie: member, body })).status;
    expect(await bad({ title: " " })).toBe(400);
    expect(await bad({ title: "x", priority: "urgent" })).toBe(400);
    expect(await bad({ title: "x", assigneeId: "usr_nobody" })).toBe(400);
    const t = await add(member, { title: "Valid" });
    expect((await api("PATCH", `/api/tasks/${str(t.id)}`, { cookie: member, body: { status: "blocked" } })).status).toBe(400);
    expect((await api("PATCH", "/api/tasks/task_missing", { cookie: member, body: { status: "done" } })).status).toBe(404);
    expect((await api("GET", "/api/tasks?list=all", { cookie: member })).status).toBe(400);
  });

  it("lets the person who created it or an admin delete", async () => {
    const mine = await add(member, { title: "Mine" });
    const theirs = await add(admin, { title: "Theirs" });
    expect((await api("DELETE", `/api/tasks/${str(theirs.id)}`, { cookie: member })).status).toBe(403);
    await apiOk("DELETE", `/api/tasks/${str(mine.id)}`, { cookie: member });
    await apiOk("DELETE", `/api/tasks/${str(theirs.id)}`, { cookie: admin });
    expect((await api("DELETE", `/api/tasks/${str(mine.id)}`, { cookie: admin })).status).toBe(404);
  });
});
