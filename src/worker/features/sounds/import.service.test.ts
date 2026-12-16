// The library import: cleaning one row of the index, and sorting a batch into rows and refusals.
import { describe, expect, it } from "vitest";
import { cleanImportRow, sortImportBatch } from "./import.service";

const TS = "2026-12-10T00:00:00.000Z";
const ROW = { id: "snd_ken-26eb8df040fc", kind: "sfx", name: "dice throw", fileKey: "drive/1AbCdEfGhIjKlMnOpQrStUv.mp3", tags: ["Dice", "dice", "throw"] };

describe("cleanImportRow", () => {
  it("accepts a Drive row and cleans tags", () => {
    const r = cleanImportRow(ROW, null, TS);
    expect(typeof r).toBe("object");
    if (typeof r === "string") return;
    expect(r.file_key).toBe(ROW.fileKey);
    expect(r.content_type).toBe("audio/mpeg");
    expect(JSON.parse(String(r.tags_json))).toEqual(["dice", "throw"]);
    expect(r.risk).toBe("safe");
  });
  it("refuses bad ids, kinds, names and file keys", () => {
    expect(cleanImportRow({ ...ROW, id: "x" }, null, TS)).toMatch(/id must/);
    expect(cleanImportRow({ ...ROW, kind: "voice" }, null, TS)).toMatch(/kind/);
    expect(cleanImportRow({ ...ROW, name: "  " }, null, TS)).toBe("name is empty");
    expect(cleanImportRow({ ...ROW, fileKey: "drive/../../etc.mp3" }, null, TS)).toMatch(/fileKey/);
    expect(cleanImportRow({ ...ROW, fileKey: "https://evil.example/x.mp3" }, null, TS)).toMatch(/fileKey/);
  });
  it("reads flags, risk and the content type from the file extension", () => {
    const r = cleanImportRow(
      { ...ROW, fileKey: "drive/1AbCdEfGhIjKlMnOpQrStUv.wav", isLoop: "1", creditRequired: true, risk: "risky", bpm: 1000 },
      "usr_1",
      TS,
    );
    if (typeof r === "string") throw new Error(r);
    expect(r).toMatchObject({ content_type: "audio/wav", is_loop: 1, credit_required: 1, risk: "risky", bpm: null, created_by: "usr_1" });
  });
});

describe("sortImportBatch", () => {
  it("keeps good rows and says why the others were refused", () => {
    const { rows, skipped } = sortImportBatch([ROW, { ...ROW }, { ...ROW, id: "snd_other-1" }, "x", { ...ROW, id: "bad" }], null, TS);
    expect([...rows.keys()]).toEqual([ROW.id]);
    expect(skipped).toEqual([
      { id: ROW.id, reason: "sent twice in this batch" },
      { id: "snd_other-1", reason: 'slug "dice-throw" sent twice in this batch' },
      { id: "?", reason: "not an object" },
      { id: "bad", reason: "id must look like snd_<letters, digits and dashes>" },
    ]);
  });
});
