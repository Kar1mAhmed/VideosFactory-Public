// The word diff between two versions of a script.
import { describe, expect, it } from "vitest";
import { diffWords } from "./word-diff";

describe("diffWords", () => {
  it("marks the words added and removed, keeping the rest", () => {
    expect(diffWords("the quick fox", "the slow fox")).toEqual([
      { kind: "same", text: "the " },
      { kind: "del", text: "quick" },
      { kind: "add", text: "slow" },
      { kind: "same", text: " fox" },
    ]);
  });

  it("returns one unchanged part for equal texts", () => {
    expect(diffWords("same words here", "same words here")).toEqual([{ kind: "same", text: "same words here" }]);
  });
});
