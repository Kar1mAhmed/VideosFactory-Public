import { describe, expect, it } from "vitest";
import type { TaskView } from "../../../../shared/contracts/tasks";
import { descriptionPreview, filterTasks, quickAddAssignee } from "./filters";

const task = (id: string, title: string, assignee: string | null, description = ""): TaskView => ({
  id,
  title,
  description,
  priority: "medium",
  status: "todo",
  assignee: assignee ? { id: assignee, name: assignee, avatarUrl: null } : null,
  createdBy: { id: "u0", name: "Ada", kind: "user" },
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  doneAt: null,
  canDelete: true,
});

describe("task filters", () => {
  const all = [task("a", "Cut the trailer", "u1"), task("b", "Pick music", null, "Quiet under the voice"), task("c", "Render", "u2")];

  it("filters by person: everyone, me, unassigned or one person", () => {
    expect(filterTasks(all, "", "", "u1").map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(filterTasks(all, "me", "", "u1").map((t) => t.id)).toEqual(["a"]);
    expect(filterTasks(all, "none", "", "u1").map((t) => t.id)).toEqual(["b"]);
    expect(filterTasks(all, "u2", "", "u1").map((t) => t.id)).toEqual(["c"]);
  });

  it("finds every word in the title or description", () => {
    expect(filterTasks(all, "", "quiet music", "u1").map((t) => t.id)).toEqual(["b"]);
    expect(filterTasks(all, "", "RENDER", "u1").map((t) => t.id)).toEqual(["c"]);
    expect(filterTasks(all, "", "nothing", "u1")).toEqual([]);
  });

  it("previews the first line without Markdown marks", () => {
    expect(descriptionPreview("\n## Make **carousels** first-class\nmore")).toBe("Make carousels first-class");
    expect(descriptionPreview("- See [the doc](https://x.test)")).toBe("See the doc");
    expect(descriptionPreview("")).toBe("");
  });

  it("gives a quick-added task to the person in the filter", () => {
    expect(quickAddAssignee("me", "u1")).toBe("u1");
    expect(quickAddAssignee("u2", "u1")).toBe("u2");
    expect(quickAddAssignee("none", "u1")).toBeNull();
    expect(quickAddAssignee("", "u1")).toBeNull();
  });
});
