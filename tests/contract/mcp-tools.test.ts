// Pins every MCP tool's name, description and input schema, and every prompt, exactly as
// Claude sessions receive them. A change here changes what running sessions see.
import { describe, expect, it } from "vitest";
import { mcpRequest } from "../helpers/mcp";

describe("MCP surface", () => {
  it("lists the same tools, descriptions and input schemas", async () => {
    const res = await mcpRequest("tools/list");
    expect(res.error).toBeUndefined();
    await expect(JSON.stringify(res.result, null, 2)).toMatchFileSnapshot("__snapshots__/mcp-tools.json");
  });

  it("lists the same prompts", async () => {
    const res = await mcpRequest("prompts/list");
    expect(res.error).toBeUndefined();
    await expect(JSON.stringify(res.result, null, 2)).toMatchFileSnapshot("__snapshots__/mcp-prompts.json");
  });

  it("answers initialize with the same server info and instructions", async () => {
    const res = await mcpRequest("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "1" } });
    expect(res.result).toMatchInlineSnapshot(`
      {
        "capabilities": {
          "prompts": {},
          "tools": {},
        },
        "instructions": "VideosFactory dashboard. Call get_started first: it returns the working instructions and what exists. Before making any video, call get_production_brief for the project and treat its style contract as binding. To help a person set up or describe a project, call project_setup_guide.",
        "protocolVersion": "2025-06-18",
        "serverInfo": {
          "name": "videos-factory",
          "title": "VideosFactory",
          "version": "1.0.0",
        },
      }
    `);
  });
});
