// Branding rules (shared/domain/branding.ts): handles, merging, colours and file keys.
import { describe, expect, it } from "vitest";
import { normalizeBranding, normalizeHandle } from "./branding";

describe("branding", () => {
  it("cleans handles from URLs and @", () => {
    expect(normalizeHandle("https://www.youtube.com/@Test.Channel")).toBe("Test.Channel");
    expect(normalizeHandle("@3ayshin.ezay ")).toBe("3ayshin.ezay");
    expect(normalizeHandle("https://www.instagram.com/alathrya.gdan/?hl=en")).toBe("alathrya.gdan");
  });
  it("merges only the keys passed, handles per platform", () => {
    const base = normalizeBranding({ channelName: "A", handles: { youtube: "a", tiktok: "b" } });
    const next = normalizeBranding({ handles: { tiktok: "", instagram: "c" }, bio: "hi" }, base);
    expect(next.channelName).toBe("A");
    expect(next.handles).toEqual({ youtube: "a", instagram: "c" });
    expect(next.bio).toBe("hi");
  });
  it("drops bad colours and file keys", () => {
    const b = normalizeBranding({
      colors: [{ name: "x", hex: "#FF5AA0" }, { hex: "pink" }],
      files: [
        { id: "f1", key: "assets/evil" },
        { id: "f2", key: "" },
      ],
    });
    expect(b.colors).toEqual([{ name: "x", hex: "#ff5aa0" }]);
    expect(b.files.map((f) => f.id)).toEqual(["f2"]);
  });
});
