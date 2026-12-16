// Reading the manifest a source package is sent with.
import { describe, expect, it } from "vitest";
import { readSourceManifest } from "./commit.service";

describe("readSourceManifest", () => {
  const sha = "a".repeat(64);
  it("needs files, a SOURCE.md, usable hashes and sizes, and no path twice", () => {
    expect(() => readSourceManifest({})).toThrow("The manifest lists no files.");
    expect(() => readSourceManifest({ files: [{ path: "a/Main.tsx", size: 1, sha256: sha }] })).toThrow("The package has no SOURCE.md.");
    expect(() => readSourceManifest({ files: [{ path: "a/SOURCE.md", size: 1, sha256: "zz" }] })).toThrow("sha256 must be 64 hex characters");
    expect(() => readSourceManifest({ files: [{ path: "a/SOURCE.md", size: 31 * 1024 * 1024, sha256: sha }] })).toThrow("a file can be up to 30 MB");
    expect(() =>
      readSourceManifest({
        files: [
          { path: "a/SOURCE.md", size: 1, sha256: sha },
          { path: "A/source.md", size: 1, sha256: sha },
        ],
      }),
    ).toThrow("twice");
  });
  it("lower-cases hashes and keeps an MD5", () => {
    expect(readSourceManifest({ files: [{ path: "a/SOURCE.md", size: 1.4, sha256: sha.toUpperCase(), md5: "ABC" }] })).toEqual([
      { path: "a/SOURCE.md", sha256: sha, size: 1, md5: "abc", image: "" },
    ]);
  });
  it("keeps the library image a picture names, and only for a picture", () => {
    const [picture, script] = readSourceManifest({
      files: [
        { path: "p/images/antilia.jpg", size: 1, sha256: sha, image: " Antilia-Street " },
        { path: "p/SOURCE.md", size: 1, sha256: sha, image: "antilia-street" },
      ],
    });
    expect(picture.image).toBe("antilia-street");
    expect(script.image).toBe("");
  });
});
