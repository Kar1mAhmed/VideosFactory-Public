// The size, length and word-count formatters: each pair gives different text for the same number on purpose.
import { describe, expect, it } from "vitest";
import { lengthAsClock, lengthWithSeconds, sizeInBytes, sizeInKilobytes, wordCount } from "./format";

describe("sizes", () => {
  it("sizeInBytes goes down to bytes; sizeInKilobytes never says less than 1 KB", () => {
    expect(sizeInBytes(512)).toBe("512 B");
    expect(sizeInKilobytes(512)).toBe("1 KB");
    expect(sizeInBytes(3 * 1024)).toBe("3 KB");
    expect(sizeInKilobytes(3 * 1024)).toBe("3 KB");
    expect(sizeInBytes(1.25 * 1048576)).toBe("1.3 MB");
    expect(sizeInKilobytes(1.25 * 1048576)).toBe("1.3 MB");
  });
});

describe("lengths", () => {
  it("lengthAsClock is m:ss; lengthWithSeconds says seconds under 10 s", () => {
    expect(lengthAsClock(null)).toBe("unknown length");
    expect(lengthWithSeconds(null)).toBe("unknown length");
    expect(lengthAsClock(4200)).toBe("0:04");
    expect(lengthWithSeconds(4200)).toBe("4.2 s");
    expect(lengthAsClock(65_000)).toBe("1:05");
    expect(lengthWithSeconds(65_000)).toBe("1:05");
  });
});

describe("wordCount", () => {
  it("counts runs of non-space characters", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount("  one two\n\nthree  ")).toBe(3);
  });
});
