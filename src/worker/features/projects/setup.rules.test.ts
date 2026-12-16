// The setup checklist of a project.
import { describe, expect, it } from "vitest";
import type { ProjectRow } from "./projects.repo";
import { projectSetup } from "./setup.rules";

const row = (over: Partial<ProjectRow> = {}): ProjectRow => ({
  id: "prj_1",
  slug: "p",
  name: "P",
  description: "",
  language: "ar",
  status: "draft",
  color: "lilac",
  style_id: null,
  custom_instructions: "",
  settings_json: "{}",
  branding_json: "{}",
  owner_id: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...over,
});

describe("projectSetup", () => {
  it("lists twelve items and counts what is filled", () => {
    const empty = projectSetup(row());
    expect(empty.total).toBe(12);
    expect(empty.done).toBe(0);
    const filled = projectSetup(row({ description: "A channel about animals", owner_id: "usr_1" }));
    expect(filled.done).toBe(2);
  });
  it("counts the voice as done for an English project on the team's voice models", () => {
    expect(projectSetup(row({ language: "en" })).items.find((i) => i.key === "voice")?.done).toBe(true);
    expect(projectSetup(row({ language: "ar" })).items.find((i) => i.key === "voice")?.done).toBe(false);
  });
});
