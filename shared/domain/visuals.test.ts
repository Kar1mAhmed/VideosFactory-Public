// The project's Visuals setting: how pictures are made (code, generated on Modal, mixed, or Claude decides).
// How a project's stored settings keep it is tested in src/worker/features/projects/settings.rules.test.ts.
import { describe, expect, it } from "vitest";
import { mayGenerate, visualsBrief, visualsOf } from "./visuals";

describe("visuals setting", () => {
  it("defaults to auto and keeps only known values", () => {
    expect(visualsOf(null)).toBe("auto");
    expect(visualsOf({ visuals: "mixed" })).toBe("mixed");
    expect(visualsOf({ visuals: "nonsense" })).toBe("auto");
  });
  it("blocks footage jobs only for code", () => {
    expect(mayGenerate("code")).toBe(false);
    expect(mayGenerate("generated")).toBe(true);
    expect(mayGenerate("mixed")).toBe(true);
    expect(mayGenerate("auto")).toBe(true);
  });
  it("tells Claude what to do in the brief", () => {
    expect(visualsBrief("code", null)).toMatch(/Do not use `generate_stills`/);
    expect(visualsBrief("generated", null)).toMatch(/Generated footage skill/);
    expect(visualsBrief("mixed", null)).toMatch(/only where drawing would fall short/);
    expect(visualsBrief("auto", "Dark Dream")).toMatch(/\(Dark Dream\).*ask the person/);
  });
});
