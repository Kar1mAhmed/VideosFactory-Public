// Names and types of files people add to the team's audio folder.
import { describe, expect, it } from "vitest";
import { folderUploadName } from "./audio-folder.rules";

describe("folderUploadName", () => {
  it("keeps audio and zip names and picks the content type from the extension", () => {
    expect(folderUploadName("Rain on tin roof.WAV")).toEqual({ name: "Rain on tin roof.WAV", contentType: "audio/wav" });
    expect(folderUploadName("pack.zip").contentType).toBe("application/zip");
    expect(folderUploadName("song.mp3").contentType).toBe("audio/mpeg");
  });
  it("strips path separators and control characters", () => {
    expect(folderUploadName("dir/sub\\x.mp3").name).toBe("dir sub x.mp3");
    expect(() => folderUploadName("../../etc/x.mp3")).toThrow();
    expect(folderUploadName("a\u0000b\nc.flac").name).toBe("a b c.flac");
  });
  it("refuses anything that is not audio", () => {
    for (const bad of ["notes.txt", "run.exe", "noext", ".mp3", "", "image.png", "doc.pdf"]) expect(() => folderUploadName(bad)).toThrow();
  });
});
