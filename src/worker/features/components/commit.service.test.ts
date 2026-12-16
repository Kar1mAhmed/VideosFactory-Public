// Reading the manifest a component package is sent with.
import { describe, expect, it } from "vitest";
import { readComponentManifest } from "./commit.service";

describe("readComponentManifest", () => {
  const sha = "a".repeat(64);
  const file = (path: string, size = 10) => ({ path, size, sha256: sha });
  const dir = "remotion/src/components/rig/";
  const good = [file(`${dir}COMPONENT.md`), { ...file(`${dir}index.tsx`), sha256: "b".repeat(64) }];

  it("accepts the component's own folders with an entry file and COMPONENT.md", () => {
    const { wanted, docPath } = readComponentManifest("rig", { files: good });
    expect(docPath).toBe(`${dir}COMPONENT.md`);
    expect(wanted.map((f) => f.path)).toEqual([`${dir}COMPONENT.md`, `${dir}index.tsx`]);
  });
  it("refuses an empty list", () => {
    expect(() => readComponentManifest("rig", { files: [] })).toThrow("The manifest lists no files.");
  });
  it("refuses a file outside the component's folders", () => {
    expect(() => readComponentManifest("rig", { files: [...good, file("remotion/src/other/x.ts")] })).toThrow(
      "remotion/src/other/x.ts: a component's files live in",
    );
  });
  it("refuses the same path twice, a bad hash, a missing size and a large text file", () => {
    expect(() => readComponentManifest("rig", { files: [...good, file(`${dir}COMPONENT.md`)] })).toThrow(`The manifest lists ${dir}COMPONENT.md twice.`);
    expect(() => readComponentManifest("rig", { files: [{ path: `${dir}a.ts`, size: 1, sha256: "x" }] })).toThrow("sha256 must be 64 hex characters");
    expect(() => readComponentManifest("rig", { files: [{ path: `${dir}a.ts`, sha256: sha }] })).toThrow("size is missing");
    expect(() => readComponentManifest("rig", { files: [file(`${dir}a.ts`, 3 * 1024 * 1024)] })).toThrow("can be up to 2 MB");
  });
  it("refuses a component without COMPONENT.md or an index file", () => {
    expect(() => readComponentManifest("rig", { files: [file(`${dir}index.tsx`)] })).toThrow(`${dir}COMPONENT.md is missing.`);
    expect(() => readComponentManifest("rig", { files: [file(`${dir}COMPONENT.md`)] })).toThrow(`${dir} has no index file.`);
  });
});
