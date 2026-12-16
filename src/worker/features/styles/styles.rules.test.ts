// Pure rules of style edits: merging tokens, adding and removing guides, and the input refusals.
import { describe, expect, it } from "vitest";
import { decodeBase64, deepMerge, mergeDocs, restoreVersionOf } from "./styles.rules";

describe("deepMerge", () => {
  it("merges objects key by key and replaces arrays and plain values", () => {
    expect(deepMerge({ a: { b: 1, c: 2 }, list: [1, 2] }, { a: { c: 3 }, list: [9] })).toEqual({ a: { b: 1, c: 3 }, list: [9] });
  });
  it("keeps the base when the patch is undefined", () => {
    expect(deepMerge({ a: 1 }, undefined)).toEqual({ a: 1 });
    expect(deepMerge({ a: 1 }, { a: undefined })).toEqual({ a: 1 });
  });
});

describe("mergeDocs", () => {
  const docs = [
    { id: "guide", title: "Guide", body: "g" },
    { id: "motion", title: "Motion", body: "m" },
  ];
  it("replaces a guide by id, keeping its title unless a new one is given, and adds new guides", () => {
    expect(
      mergeDocs(
        docs,
        [
          { id: "guide", body: "g2" },
          { id: "sound", body: "s" },
        ],
        undefined,
      ),
    ).toEqual([
      { id: "guide", title: "Guide", body: "g2" },
      { id: "motion", title: "Motion", body: "m" },
      { id: "sound", title: "sound", body: "s" },
    ]);
  });
  it("removes guides by id and skips entries without an id or a body", () => {
    expect(mergeDocs(docs, [{ id: "", body: "x" }, { id: "new" }], ["motion"])).toEqual([{ id: "guide", title: "Guide", body: "g" }]);
  });
});

describe("input refusals", () => {
  it("asks which version to restore", () => {
    expect(restoreVersionOf(3)).toBe(3);
    expect(() => restoreVersionOf("3")).toThrow("Say which version to restore.");
  });
  it("refuses data that is not base64", () => {
    expect(Array.from(decodeBase64("AAEC"))).toEqual([0, 1, 2]);
    expect(() => decodeBase64("***")).toThrow("data_base64 is not valid base64.");
  });
});
