// Pure rules of branding files: pending upload slots.
import { describe, expect, it } from "vitest";
import { withPendingSlot } from "./branding.rules";

describe("withPendingSlot", () => {
  it("drops pending slots older than a day, keeps uploaded files and adds the new slot", () => {
    const now = Date.parse("2026-02-02T00:00:00.000Z");
    const file = (id: string, key: string, addedAt: string) => ({ id, kind: "logo" as const, label: "", key, contentType: "", size: 0, addedAt });
    const files = [file("old", "", "2026-01-30T00:00:00.000Z"), file("done", "assets/x.png", "2026-01-01T00:00:00.000Z"), file("fresh", "", "2026-02-01T12:00:00.000Z")];
    expect(withPendingSlot(files, file("new", "", "2026-02-02T00:00:00.000Z"), now).map((f) => f.id)).toEqual(["done", "fresh", "new"]);
  });
});
