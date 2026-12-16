// Pure rules of package files: paths, types, versions, finding a file, pointers.
import { describe, expect, it } from "vitest";
import { type SourceFile, cleanPath, fileType, findPackageFile, isTextFile, mediaKind, pointerHelp, versionNumber } from "./sources.rules";

describe("cleanPath", () => {
  it("keeps a relative path and turns backslashes round", () => {
    expect(cleanPath("remotion\\src\\a.tsx")).toBe("remotion/src/a.tsx");
  });
  it("refuses absolute paths, dot segments, empty segments and odd characters", () => {
    for (const bad of ["/etc/passwd", "a/../b", "a//b", "./a", "a:b", "", 7]) expect(() => cleanPath(bad)).toThrow("Not a usable file path");
  });
});

describe("file types", () => {
  it("serves code as text, and knows which files are media", () => {
    expect(fileType("a/b.tsx")).toBe("text/plain");
    expect(fileType("a.JSON")).toBe("application/json");
    expect(fileType("a.bin")).toBe("application/octet-stream");
    expect(isTextFile("x.json")).toBe(true);
    expect(isTextFile("x.mp3")).toBe(false);
    expect([mediaKind("a.mp3"), mediaKind("a.png"), mediaKind("a.mov"), mediaKind("a.woff2"), mediaKind("a.ts")]).toEqual([
      "audio",
      "image",
      "video",
      "font",
      "",
    ]);
  });
});

describe("versionNumber", () => {
  it("reads whole numbers from 1, from a number or a string", () => {
    expect([versionNumber(2), versionNumber("3"), versionNumber(" "), versionNumber(0), versionNumber(1.5), versionNumber("x")]).toEqual([
      2,
      3,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });
});

describe("findPackageFile", () => {
  const f = (path: string): SourceFile => ({ path, sha256: "", size: 1, key: "", origin: "blob" });
  const files = [f("remotion/src/v/Main.tsx"), f("remotion/src/v/SOURCE.md"), f("remotion/src/w/SOURCE.md")];
  it("finds by full path, or by a tail that only one file has", () => {
    expect(findPackageFile(files, "./remotion/src/v/Main.tsx", "source").path).toBe("remotion/src/v/Main.tsx");
    expect(findPackageFile(files, "Main.tsx", "source").path).toBe("remotion/src/v/Main.tsx");
  });
  it("asks for the full path when a name matches several files, and names the owner when none does", () => {
    expect(() => findPackageFile(files, "SOURCE.md", "source")).toThrow('"SOURCE.md" matches 2 files');
    expect(() => findPackageFile(files, "x.ts", "component")).toThrow('The component has no file "x.ts".');
  });
});

describe("pointerHelp", () => {
  it("says which tool fetches each pointer", () => {
    expect(pointerHelp("sound:whoosh")).toContain("`get_sounds`");
    expect(pointerHelp("image:antilia")).toContain("`get_images`");
    expect(pointerHelp("voiceover:vo_1")).toContain("`get_voiceover`");
    expect(pointerHelp("unlinked")).toContain("no pointer");
    expect(pointerHelp("blob")).toBe("stored in this package");
  });
});
