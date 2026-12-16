// The signed upload of a sound's file looks the sound up before it reads the body, so an unknown
// sound answers 404 without the upload being read.
import { describe, expect, it } from "vitest";
import type { Env } from "../../platform/env";
import { uploadSoundFile } from "./sounds.files";

// A database that knows no rows.
const empty = { prepare: () => ({ bind: () => ({ first: async () => null, all: async () => ({ results: [] }) }) }) };
const env = { DB: empty } as unknown as Env;

describe("uploadSoundFile", () => {
  it("answers 404 for an unknown sound without reading the body", async () => {
    let read = false;
    const bytes = async () => {
      read = true;
      return new ArrayBuffer(8);
    };
    await expect(uploadSoundFile(env, { sound: "snd_missing", bytes, contentType: "audio/mpeg" })).rejects.toMatchObject({ status: 404 });
    expect(read).toBe(false);
  });
});
