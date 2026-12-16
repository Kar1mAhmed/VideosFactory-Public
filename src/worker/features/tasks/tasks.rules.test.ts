import { describe, expect, it } from "vitest";
import { doneAtAfter, mayDeleteTask, taskAssigneeId, taskDescription, taskList, taskPriority, taskStatus, taskTitle } from "./tasks.rules";

describe("task rules", () => {
  it("needs a title and keeps the description optional", () => {
    expect(taskTitle("  Cut the trailer  ")).toBe("Cut the trailer");
    expect(() => taskTitle("  ")).toThrow(/title/);
    expect(() => taskTitle("x".repeat(201))).toThrow(/at most/);
    expect(taskDescription(undefined)).toBe("");
    expect(() => taskDescription("x".repeat(5001))).toThrow(/at most/);
  });

  it("takes high, medium or low, medium by default", () => {
    expect(taskPriority(undefined)).toBe("medium");
    expect(taskPriority("HIGH")).toBe("high");
    expect(() => taskPriority("urgent")).toThrow(/high, medium, low/);
  });

  it("takes todo, doing or done", () => {
    expect(taskStatus("doing")).toBe("doing");
    expect(() => taskStatus("blocked")).toThrow(/todo, doing, done/);
    expect(() => taskStatus(undefined)).toThrow();
  });

  it("reads the list, open by default", () => {
    expect(taskList(undefined)).toBe("open");
    expect(taskList("done")).toBe("done");
    expect(() => taskList("all")).toThrow(/open or done/);
  });

  it("reads nobody as null", () => {
    expect(taskAssigneeId(null)).toBeNull();
    expect(taskAssigneeId("")).toBeNull();
    expect(taskAssigneeId("u1")).toBe("u1");
    expect(() => taskAssigneeId(5)).toThrow();
  });

  it("sets the done time on the move to done, keeps it, and clears it when reopened", () => {
    expect(doneAtAfter({ status: "todo", done_at: null }, "done", "T2")).toBe("T2");
    expect(doneAtAfter({ status: "done", done_at: "T1" }, "done", "T2")).toBe("T1");
    expect(doneAtAfter({ status: "done", done_at: "T1" }, "doing", "T2")).toBeNull();
  });

  it("lets the person who created it or an admin delete", () => {
    expect(mayDeleteTask({ id: "u1", role: "member" }, { created_by: "u1" })).toBe(true);
    expect(mayDeleteTask({ id: "u2", role: "member" }, { created_by: "u1" })).toBe(false);
    expect(mayDeleteTask({ id: "u2", role: "admin" }, { created_by: "u1" })).toBe(true);
  });
});
