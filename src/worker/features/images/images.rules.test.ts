// Pure rules of images: checking an idea picture's upload and reading a body.
import { describe, expect, it } from "vitest";
import type { ImageRow } from "./images.repo";
import { checkUpload, dimensionOrNull, editedImageFields, intOrNull, kindOf, linkOf, newImageFields, rightsOf, tagsOf } from "./images.rules";

const LINKS = { fileUrl: "https://upload.example/a.jpg", sourceUrl: "https://example.org/a", searchTerms: "antilia mumbai" };

describe("checkUpload", () => {
  it("takes the four image types and stores image/jpg as image/jpeg", () => {
    expect(checkUpload("image/jpg; charset=binary", 10)).toEqual({ type: "image/jpg", ext: "jpg", storedType: "image/jpeg" });
    expect(checkUpload("IMAGE/SVG+XML", 10)).toEqual({ type: "image/svg+xml", ext: "svg", storedType: "image/svg+xml" });
  });
  it("refuses another type, an empty file and one over 3 MB, in that order", () => {
    expect(() => checkUpload("image/gif", 0)).toThrow("Upload a JPG, PNG, WebP or SVG image.");
    expect(() => checkUpload("image/png", 0)).toThrow("That file is empty.");
    expect(() => checkUpload("image/png", 3 * 1024 * 1024 + 1)).toThrow(/^That image is 3\.0 MB; the limit is 3 MB\./);
  });
});

describe("reading a body", () => {
  it("refuses a missing kind before a missing name", () => {
    expect(() => newImageFields({ name: "" })).toThrow(/^Say what it is/);
    expect(() => newImageFields({ kind: "photo", name: "  " })).toThrow("Give the image a name.");
  });
  it("asks a new image for its file link, its source page and its search terms, in that order", () => {
    const base = { kind: "photo", name: "Antilia" };
    expect(() => newImageFields(base)).toThrow(/^Give file_url/);
    expect(() => newImageFields({ ...base, fileUrl: "not a link" })).toThrow(/^Give file_url/);
    expect(() => newImageFields({ ...base, fileUrl: LINKS.fileUrl })).toThrow(/^Give source_url/);
    expect(() => newImageFields({ ...base, fileUrl: LINKS.fileUrl, sourceUrl: LINKS.sourceUrl })).toThrow(/^Give search_terms/);
    expect(newImageFields({ ...base, ...LINKS })).toMatchObject({ file_url: LINKS.fileUrl, source_url: LINKS.sourceUrl, search_terms: "antilia mumbai" });
  });
  it("trims, caps and defaults each field", () => {
    const f = newImageFields({ kind: "logo", name: " Reliance ", tags: ["A", "a", " b ", 3], width: "800", height: 0, rights: "nope", ...LINKS });
    expect(f).toMatchObject({
      kind: "logo",
      name: "Reliance",
      tags_json: '["a","b"]',
      width: 800,
      height: null,
      rights: "unclear",
      source_url: LINKS.sourceUrl,
      notes: "",
    });
  });
  it("keeps what an edit leaves out, and checks the name before the kind", () => {
    const row = { ...newImageFields({ kind: "photo", name: "Antilia", ...LINKS }), id: "img_1", slug: "antilia" } as unknown as ImageRow;
    expect(editedImageFields(row, { notes: "verified" })).toMatchObject({ kind: "photo", name: "Antilia", notes: "verified", file_url: LINKS.fileUrl });
    expect(editedImageFields(row, { fileUrl: "https://new.example/b.png", searchTerms: " antilia tower " })).toMatchObject({
      file_url: "https://new.example/b.png",
      search_terms: "antilia tower",
    });
    expect(() => editedImageFields(row, { name: "", kind: "nope" })).toThrow("Give the image a name.");
    expect(() => editedImageFields(row, { kind: "nope" })).toThrow(/^Say what it is/);
  });
  it("reads kinds, rights, tags and numbers loosely", () => {
    expect(kindOf("texture")).toBe("texture");
    expect(rightsOf("press")).toBe("press");
    expect(tagsOf("x")).toEqual([]);
    expect(linkOf(" http://a.b/c ")).toBe("http://a.b/c");
    expect(linkOf("ftp://a.b")).toBe("");
    expect(tagsOf(Array.from({ length: 20 }, (_, i) => `t${i}`))).toHaveLength(12);
    expect(intOrNull(" 12.6 ", 1, 40_000)).toBe(13);
    expect(intOrNull("", 1, 40_000)).toBeNull();
    expect(dimensionOrNull(1920.4)).toBe(1920);
    expect(dimensionOrNull(0)).toBeNull();
    expect(dimensionOrNull("1920")).toBeNull();
  });
});
