// How a video is cut into chunks for TikTok's FILE_UPLOAD (src/worker/integrations/tiktok.ts).
import { describe, expect, it } from "vitest";
import { tiktokChunks } from "./tiktok";

const MB = 1024 * 1024;

describe("tiktokChunks", () => {
  it("sends a file up to 64 MB as one chunk the size of the whole file", () => {
    expect(tiktokChunks(24)).toEqual({ chunkSize: 24, chunkCount: 1 });
    // The 14.8 MB render TikTok refused as "chunk size is invalid" when it was declared as one 10 MB chunk.
    expect(tiktokChunks(14_800_000)).toEqual({ chunkSize: 14_800_000, chunkCount: 1 });
    expect(tiktokChunks(64 * MB)).toEqual({ chunkSize: 64 * MB, chunkCount: 1 });
  });

  it("cuts a bigger file in 10 MB chunks, the last one taking the rest", () => {
    const size = 64 * MB + 1;
    const { chunkSize, chunkCount } = tiktokChunks(size);
    expect({ chunkSize, chunkCount }).toEqual({ chunkSize: 10_000_000, chunkCount: 6 });
    const last = size - (chunkCount - 1) * chunkSize;
    expect(last).toBeGreaterThanOrEqual(chunkSize);
    expect(last).toBeLessThan(2 * chunkSize);
  });
});
