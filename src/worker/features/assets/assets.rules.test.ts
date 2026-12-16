// The pure rule of assets: which image types may be uploaded, and the extension each is kept under.
import { describe, expect, it } from "vitest";
import { assetExtension } from "./assets.rules";

describe("assetExtension", () => {
  it("names the extension of each accepted image type", () => {
    expect(assetExtension("image/png")).toBe("png");
    expect(assetExtension("image/jpeg")).toBe("jpg");
    expect(assetExtension("image/svg+xml")).toBe("svg");
  });

  it.each(["text/plain", "image/tiff", ""])("refuses %j with a 415", (type) => {
    expect(() => assetExtension(type)).toThrow("Upload a PNG, JPG, WebP, GIF or SVG image.");
    try {
      assetExtension(type);
    } catch (e) {
      expect((e as { status: number }).status).toBe(415);
    }
  });
});
