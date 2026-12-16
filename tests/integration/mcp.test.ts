// The MCP endpoint itself: tokens, the JSON-RPC protocol, and the tools every session starts with.
import { beforeAll, describe, expect, it } from "vitest";
import { signIn } from "../helpers/auth";
import { apiOk, str, type JsonObject } from "../helpers/http";
import { mcpCall, mcpOk, mcpRaw, mcpRequest, mcpToken } from "../helpers/mcp";
import { seedProject, seedSkill } from "../helpers/seed";
import { stable, stableText } from "../helpers/stable";

let admin = "";

beforeAll(async () => {
  admin = await signIn("admin");
});

describe("access", () => {
  it("asks for a token when there is none", async () => {
    const res = await mcpRaw({ jsonrpc: "2.0", id: 1, method: "ping" }, { token: null });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe('Bearer realm="videos-factory"');
    expect(res.body).toEqual({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32001, message: "Send an access token: Authorization: Bearer <token>. Create one in the dashboard under Claude." },
    });
  });

  it("refuses a wrong token and a revoked one", async () => {
    const wrong = await mcpRaw({ jsonrpc: "2.0", id: 1, method: "ping" }, { token: "vf_not-a-real-token" });
    expect(wrong.status).toBe(401);
    expect(wrong.body).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "That access token is not valid or was revoked." } });

    const created = await apiOk("POST", "/api/claude/tokens", { cookie: admin, body: { name: "Short lived" } });
    expect((await mcpRaw({ jsonrpc: "2.0", id: 1, method: "ping" }, { token: str(created.token) })).status).toBe(200);
    await apiOk("DELETE", `/api/claude/tokens/${str(created.id)}`, { cookie: admin });
    expect((await mcpRaw({ jsonrpc: "2.0", id: 1, method: "ping" }, { token: str(created.token) })).status).toBe(401);
  });

  it("accepts only POST, and only JSON", async () => {
    const get = await mcpRaw(undefined, { method: "GET" });
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toBe("POST");
    expect(get.body).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Use POST." } });
    const garbage = await mcpRaw("{not json");
    expect(garbage.status).toBe(400);
    expect(garbage.body).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  });
});

describe("protocol", () => {
  it("answers initialize with the protocol version asked for when it knows it, else its newest", async () => {
    const known = await mcpRequest("initialize", { protocolVersion: "2024-11-05" });
    expect((known.result as JsonObject).protocolVersion).toBe("2024-11-05");
    const unknown = await mcpRequest("initialize", { protocolVersion: "1999-01-01" });
    expect((unknown.result as JsonObject).protocolVersion).toBe("2025-06-18");
  });

  it("answers ping, a batch, and nothing for a notification", async () => {
    expect(await mcpRequest("ping")).toEqual({ jsonrpc: "2.0", id: expect.any(Number), result: {} });
    const batch = await mcpRaw([
      { jsonrpc: "2.0", id: "a", method: "ping" },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: "b", method: "nope" },
    ]);
    expect(batch.body).toEqual([
      { jsonrpc: "2.0", id: "a", result: {} },
      { jsonrpc: "2.0", id: "b", error: { code: -32601, message: "Method not found: nope" } },
    ]);
    const note = await mcpRaw({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(note.status).toBe(202);
    expect(note.body).toBeNull();
  });

  it("answers an unknown tool with a JSON-RPC error, and a failing tool with an error result", async () => {
    expect(await mcpRequest("tools/call", { name: "no_such_tool", arguments: {} })).toEqual({
      jsonrpc: "2.0",
      id: expect.any(Number),
      error: { code: -32602, message: "Unknown tool: no_such_tool" },
    });
    const failed = await mcpRequest("tools/call", { name: "get_project", arguments: { project: "" } });
    expect(failed.result).toEqual({ content: [{ type: "text", text: "Say which project: pass its id, slug or name." }], isError: true });
  });

  it("gives the setup_project prompt, and refuses an unknown prompt", async () => {
    const prompt = await mcpRequest("prompts/get", { name: "setup_project", arguments: { project: "my-channel" } });
    expect(stable(prompt.result)).toMatchInlineSnapshot(`
      {
        "description": "Claude interviews you about a channel and fills in the project: concept, audience, tone, topics, instructions and voice.",
        "messages": [
          {
            "content": {
              "text": "Connect to the videos-factory MCP server and call get_started.

      Help me fill in a project. I do not want to type into forms: ask me, and write it down for me.

      Project ID: my-channel

      Work in this order:
      1. Call project_setup_guide with the project ID above. It returns how to run this and what the project already has.
      2. Tell me in a few lines what is already filled and what is empty.
      3. Interview me two or three questions at a time. When I am unsure, give me options to pick from.
      4. Save each thing as we settle it and tell me what you saved. Where something is already written, show me the change and wait for my yes.
      5. Write the project instructions section by section with edit_project_instructions.
      6. For the voice, search with search_voices and give me links to listen to. I choose.
      7. Then the branding: read the social-branding skill (get_skill), propose a few channel names with matching handles, a bio and a channel description, and save what I pick. Show me logo directions I can compare before making the files.
      8. At the end, call get_project and tell me what is done and what is left for me.

      Do not make a video, and do not set the project to active unless I ask.",
              "type": "text",
            },
            "role": "user",
          },
        ],
      }
    `);
    expect(await mcpRequest("prompts/get", { name: "nope" })).toMatchObject({ error: { code: -32602, message: "Unknown prompt: nope" } });
  });

  it("records when a token was last used", async () => {
    await mcpToken();
    await mcpRequest("ping");
    const claude = await apiOk("GET", "/api/claude", { cookie: admin });
    const tokens = claude.tokens as JsonObject[];
    expect(tokens.find((t) => t.name === "Test session")?.last_used_at).toEqual(expect.stringMatching(/^\d{4}-/));
  });
});

describe("starting tools", () => {
  it("get_started returns the instructions, then what exists", async () => {
    const project = await seedProject({ name: "Started project" });
    await seedSkill({ name: "Started skill", description: "A skill for get_started" });
    const text = await mcpOk("get_started");
    const claude = await apiOk("GET", "/api/claude", { cookie: admin });
    const instructions = str(claude.instructions);
    expect(text.startsWith(instructions)).toBe(true);
    await expect(stableText(text.slice(instructions.length))).toMatchFileSnapshot("__snapshots__/get_started-after-instructions.md");
    expect(text).toContain(`- **Started project** (\`${str(project.slug)}\`, id \`${str(project.id)}\`): draft, en, style Base style`);
  });

  it("list_projects and get_project describe a project", async () => {
    const project = await seedProject({ name: "Described project", description: "A project Claude reads." });
    const list = JSON.parse(await mcpOk("list_projects")) as JsonObject[];
    expect(stable(list.find((p) => p.id === project.id))).toMatchInlineSnapshot(`
      {
        "description": "A project Claude reads.",
        "id": "<prj-id>",
        "language": "en",
        "name": "Described project",
        "owner": "Ada Admin",
        "slug": "described-project",
        "status": "draft",
        "style": "Base style",
        "styleVersion": 1,
      }
    `);
    await expect(stableText(await mcpOk("get_project", { project: "Described project" }))).toMatchFileSnapshot("__snapshots__/get_project.md");
  });

  it("get_production_brief is the same document the dashboard shows", async () => {
    const project = await seedProject({ name: "Brief by MCP" });
    const viaMcp = await mcpOk("get_production_brief", { project: str(project.slug) });
    const viaApi = await apiOk("GET", `/api/projects/${str(project.id)}/brief`, { cookie: admin });
    expect(viaMcp).toBe(viaApi.brief);
    const withoutSkills = await mcpOk("get_production_brief", { project: str(project.id), include_skills: false });
    expect(withoutSkills.length).toBeLessThanOrEqual(viaMcp.length);
    expect(await mcpCall("get_production_brief", { project: "zzz-no-such-project-zzz" })).toMatchObject({ isError: true });
  });

  it("project_setup_guide and log_activity", async () => {
    await expect(stableText(await mcpOk("project_setup_guide"))).toMatchFileSnapshot("__snapshots__/project_setup_guide.md");
    expect(await mcpOk("log_activity", { summary: "Finished the octopus video" })).toBe("Logged.");
    const activity = (await apiOk("GET", "/api/activity", { cookie: admin })).activity as JsonObject[];
    expect(activity[0]).toMatchObject({
      actor_kind: "claude",
      actor_name: "Claude (Test session)",
      action: "note",
      entity_type: "session",
      summary: "Finished the octopus video",
    });
  });
});
