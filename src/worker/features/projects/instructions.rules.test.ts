// Pure rules of the project instructions: editing one section, and listing the sections.
import { describe, expect, it } from "vitest";
import { editInstructionSections, instructionSections } from "./instructions.rules";

describe("editInstructionSections", () => {
  const md = "Intro\n\n## Hook\n\nOld hook\n\n## Closing\n\nBye\n";
  it("replaces a section by heading, case ignored, keeping its title", () => {
    expect(editInstructionSections(md, { mode: "set_section", heading: "hook", body: "New hook" })).toBe("Intro\n\n## Hook\n\nNew hook\n\n## Closing\n\nBye\n");
  });
  it("adds a missing section at the end and appends text", () => {
    expect(editInstructionSections(md, { mode: "set_section", heading: "## Never", body: "Lie" })).toBe(md.trim() + "\n\n## Never\n\nLie\n");
    expect(editInstructionSections("", { mode: "append", body: "Text" })).toBe("Text\n");
  });
  it("removes a section, and ignores headings inside code fences", () => {
    expect(editInstructionSections(md, { mode: "remove_section", heading: "Hook" })).toBe("Intro\n\n## Closing\n\nBye\n");
    const fenced = "```\n## Hook\n```\n";
    expect(() => editInstructionSections(fenced, { mode: "remove_section", heading: "Hook" })).toThrow(/no section called "Hook". Sections: none/);
  });
  it("refuses an edit without a heading or a body", () => {
    expect(() => editInstructionSections(md, { mode: "append", body: " " })).toThrow(/text to append/);
    expect(() => editInstructionSections(md, { mode: "set_section", body: "x" })).toThrow(/section heading/);
    expect(() => editInstructionSections(md, { mode: "set_section", heading: "Hook" })).toThrow(/section body/);
  });
  it("lists the sections", () => {
    expect(instructionSections(md)).toEqual(["Hook", "Closing"]);
  });
});
