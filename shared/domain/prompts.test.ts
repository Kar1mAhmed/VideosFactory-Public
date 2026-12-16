// The ready prompt the start guide gives for a creator's first video.
import { describe, expect, it } from "vitest";
import { videoPrompt } from "./prompts";

describe("videoPrompt", () => {
  const text = videoPrompt("cara-cats", "Cara's cats");

  it("names the project by name and ID", () => {
    expect(text).toContain('my project "Cara\'s cats". Project ID: cara-cats');
  });

  it("uses only tools a creator's token may call", () => {
    // creators.rules.ts: no script tools for a creator; the script is agreed in the chat.
    expect(text).not.toMatch(/add_scripts|get_script_work|revise_script/);
    for (const tool of ["get_started", "get_production_brief", "get_skill", "list_videos", "generate_voiceover", "add_video"]) expect(text).toContain(tool);
  });

  it("waits for a yes on the script and leaves posting to the person", () => {
    expect(text).toContain("Wait for my yes before recording");
    expect(text).toContain("Do not schedule or post it.");
  });
});
