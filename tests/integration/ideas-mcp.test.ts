// The MCP side of the ideas board, in its own file so idea numbers and lists start from an empty board.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { linksIn, pngBytes } from "../helpers/files";
import { api } from "../helpers/http";
import { mcpCall, mcpOk } from "../helpers/mcp";
import { stable, stableText } from "../helpers/stable";

beforeAll(async () => {
  await signIn("admin");
});

describe("ideas board through MCP", () => {
  it("adds an idea, uploads a picture through the signed link, claims, notes and finishes it", async () => {
    const added = await mcpOk("add_idea", {
      title: "Octopus dreams",
      description: "Do octopuses dream?",
      url: "https://www.tiktok.com/@x/video/1",
      tags: ["octopus"],
    });
    expect(stableText(added)).toMatchInlineSnapshot(`
      "Added idea **#1 Octopus dreams**. It is open for anyone to take.

      To add pictures (screenshots of the reel, JPG, PNG or WebP, at most 3 MB each: resize a larger one to 2560 px on its longest side first; an idea holds 8, it has 0), send each file to this link. Add \`&cover=1\` to make one the cover; the first picture is the cover by default. The link works for two hours.

      \`\`\`bash
      curl -fsS -X PUT -H "Content-Type: image/jpeg" --data-binary @"path/to/screenshot.jpg" "https://videos.test/api/dl/ideas/<ida-id>?exp=<exp>&sig=<sig>"
      \`\`\`"
    `);
    const [put] = linksIn(added);
    const upload = await api("PUT", `${put}&cover=1`, { body: pngBytes(), headers: { "content-type": "image/png" } });
    expect(upload.status).toBe(200);
    expect(stable(upload.json)).toEqual({ ok: true, idea: expect.any(Number), image: "<idi-id>" });

    const n = String(upload.json?.idea);
    expect(stableText(await mcpOk("get_idea", { idea: n }))).toMatchInlineSnapshot(`
      "# Idea #1: Octopus dreams

      - Status: **open**
      - Link: https://www.tiktok.com/@x/video/1 (tiktok)
      - Added <date> by Claude (Test session)
      - Tags: octopus

      ## Description

      Do octopuses dream?

      Cover"
    `);
    expect(stableText(await mcpOk("claim_idea", { idea: n }))).toMatchInlineSnapshot(
      `"Idea #1 Octopus dreams is in progress under Ada Admin. Leave what you learn with add_idea_note, and mark it done with set_idea_status when it has become something."`,
    );
    expect(await mcpOk("add_idea_note", { idea: `#${n}`, note: "Two sources agree." })).toBe(`Noted on idea #${n}.`);
    expect(await mcpOk("set_idea_status", { idea: n, status: "done", result: "Script written" })).toBe(
      `Idea #${n} Octopus dreams is now done: Script written.`,
    );
    expect(stableText(await mcpOk("list_ideas", {}))).toMatchInlineSnapshot(`
      "1 idea (0 open, 0 in progress, 1 done; dropped ones hidden):

      - **#1 Octopus dreams** (done, tiktok, 1 picture, 1 note) https://www.tiktok.com/@x/video/1 Tags: octopus."
    `);
    expect(await mcpCall("get_idea", { idea: "abc" })).toMatchObject({ isError: true, text: "Which idea? Give its number, like 12 or #12." });
  });
});
