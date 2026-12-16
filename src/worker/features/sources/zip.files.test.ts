// Building a zip of a package version.
import { describe, expect, it } from "vitest";
import { buildZip, crc32 } from "./zip.files";

describe("buildZip", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("writes a local header per file and an end record that counts them", () => {
    const data = new TextEncoder().encode("hi");
    const zip = buildZip([{ path: "a.txt", data }]);
    const view = new DataView(zip.buffer);
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    expect(zip.length).toBe(30 + 5 + 2 + 46 + 5 + 22);
    expect(view.getUint32(zip.length - 22, true)).toBe(0x06054b50);
    expect(view.getUint16(zip.length - 22 + 8, true)).toBe(1);
  });
});
