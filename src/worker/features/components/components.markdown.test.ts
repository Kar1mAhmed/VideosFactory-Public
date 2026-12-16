// A component's line in the catalogue, and the rule sessions read.
import { describe, expect, it } from "vitest";
import type { ComponentView } from "../../../../shared/contracts/components";
import { COMPONENT_RULE, componentLine } from "./components.markdown";
import { COMPONENT_KINDS } from "./components.service";

const base: ComponentView = {
  id: "cmp_1",
  slug: "manqool-mascot",
  name: "Manqool mascot",
  kind: "character",
  projectId: "prj_1",
  projectName: "منقول",
  summary: "The narrator with nine mouth shapes",
  useWhen: "every video",
  avoidWhen: "",
  alwaysUse: true,
  status: "active",
  version: 3,
  hasPreview: true,
  forkedFrom: null,
  originSource: null,
  uses: 4,
  lastUsed: null,
  fileCount: 5,
  size: 9000,
  createdByName: null,
  createdAt: "2026-12-11T00:00:00.000Z",
  updatedAt: "2026-12-11T00:00:00.000Z",
};

describe("componentLine", () => {
  it("gives the slug, version, use count and the notes as sentences", () => {
    expect(componentLine(base)).toBe(
      "- `manqool-mascot` **Manqool mascot** (character, v3, used in 4 videos): The narrator with nine mouth shapes. Use when: every video.",
    );
  });
  it("names the project when asked, and marks unused and retired ones", () => {
    expect(componentLine({ ...base, uses: 0 }, true)).toContain("(character, منقول, v3, not used yet)");
    expect(componentLine({ ...base, uses: 1 })).toContain("(character, v3, used in 1 video)");
    expect(componentLine({ ...base, status: "retired", avoidWhen: "Latin text." }, true)).toMatch(
      /منقول, v3, used in 4 videos, retired\).*Not for: Latin text\.$/,
    );
  });
});

describe("the rule and the kinds", () => {
  it("covers helpers as well as the style kinds", () => {
    expect(COMPONENT_KINDS).toContain("character");
    expect(COMPONENT_KINDS).toContain("helper");
  });
  it("names the tools and says reuse is never forced", () => {
    for (const word of ["search_components", "get_component", "save_component", "Always use", "never a duty"]) expect(COMPONENT_RULE).toContain(word);
  });
});
