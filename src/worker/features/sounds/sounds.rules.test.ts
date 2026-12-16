// Reading a sound's fields.
import { describe, expect, it } from "vitest";
import { kindOf, mergeTags, numberOrNull, tagsOf } from "./sounds.rules";

describe("reading a sound's fields", () => {
  it("accepts sfx and music and refuses anything else", () => {
    expect(kindOf("music")).toBe("music");
    expect(() => kindOf("noise")).toThrow('Say what it is: "sfx" for a sound effect or "music" for a music track.');
  });
  it("cleans tags and numbers", () => {
    expect(tagsOf([" Paper ", "paper", "", 3])).toEqual(["paper"]);
    expect(tagsOf("paper")).toEqual([]);
    expect(numberOrNull("12", 1, 20)).toBe(12);
    expect(numberOrNull(30, 1, 20)).toBeNull();
    expect(numberOrNull("", 1, 20)).toBeNull();
  });
  it("merges tag edits: replace, add and remove", () => {
    expect(mergeTags('["door"]', { add: ["Swipe"] })).toEqual(["door", "swipe"]);
    expect(mergeTags('["door","old"]', { tags: ["new"], add: ["door"], remove: ["door"] })).toEqual(["new"]);
    expect(mergeTags("", { remove: ["x"] })).toEqual([]);
  });
});
