// Filtering, counting and sorting the projects list.
import { describe, expect, it } from "vitest";
import type { ProjectListItem } from "../../../../shared/contracts/projects";
import { countByStatus, filterProjects } from "./project-filter";

const project = (p: Partial<ProjectListItem> & { id: string }): ProjectListItem =>
  ({
    slug: p.id,
    name: p.id,
    description: "",
    language: "en",
    status: "draft",
    ownerId: null,
    ownerName: null,
    styleName: null,
    updatedAt: "2026-01-01T00:00:00Z",
    ...p,
  }) as ProjectListItem;

const list = [
  project({ id: "b", name: "Bees", status: "active", ownerId: "u1", updatedAt: "2026-03-01T00:00:00Z", language: "ar-EG" }),
  project({ id: "a", name: "Ants", status: "paused", updatedAt: "2026-02-01T00:00:00Z", description: "Tiny animals" }),
  project({ id: "c", name: "Cats", status: "draft", ownerId: "u1", updatedAt: "2026-04-01T00:00:00Z" }),
];

describe("filterProjects", () => {
  it("counts every status", () => {
    expect(countByStatus(list)).toEqual({ all: 3, active: 1, draft: 1, paused: 1 });
  });

  it("sorts by last update by default, by name, or by status", () => {
    const base = { query: "", status: "all" as const, mineOf: null };
    expect(filterProjects(list, { ...base, sort: "updated" }).map((p) => p.id)).toEqual(["c", "b", "a"]);
    expect(filterProjects(list, { ...base, sort: "name" }).map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(filterProjects(list, { ...base, sort: "status" }).map((p) => p.id)).toEqual(["b", "c", "a"]);
  });

  it("searches name, description and language label, every word", () => {
    const f = { status: "all" as const, mineOf: null, sort: "name" };
    expect(filterProjects(list, { ...f, query: "tiny" }).map((p) => p.id)).toEqual(["a"]);
    expect(filterProjects(list, { ...f, query: "egyptian bees" }).map((p) => p.id)).toEqual(["b"]);
    expect(filterProjects(list, { ...f, query: "egyptian cats" })).toEqual([]);
  });

  it("filters by status and by owner", () => {
    expect(filterProjects(list, { query: "", status: "draft", mineOf: null, sort: "name" }).map((p) => p.id)).toEqual(["c"]);
    expect(filterProjects(list, { query: "", status: "all", mineOf: "u1", sort: "name" }).map((p) => p.id)).toEqual(["b", "c"]);
  });
});
