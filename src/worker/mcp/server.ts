// The MCP endpoint Claude sessions connect to (Streamable HTTP, stateless JSON
// responses). It is the only door Claude uses: it never touches D1 or R2 directly.
// This file holds the JSON-RPC protocol and the token check; the tools are listed in
// registry.ts and live in each feature's *.mcp.ts.

import { Hono } from "hono";
import { checkCreatorTool, isCreatorTool } from "../features/creators";
import { findAccessToken, touchAccessToken } from "../features/settings";
import type { Actor, Env } from "../platform/env";
import { AppError } from "../platform/errors";
import { publicOrigin } from "../platform/http";
import { prompts } from "./prompts";
import { tools } from "./registry";
import type { Args } from "./types";

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];

interface RpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Args;
}

async function handle(env: Env, actor: Actor, msg: RpcRequest): Promise<unknown | null> {
  const reply = (result: unknown) => ({ jsonrpc: "2.0", id: msg.id, result });
  const error = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  if (msg.id === undefined || msg.id === null) return null; // a notification: nothing to answer

  switch (msg.method) {
    case "initialize": {
      const asked = typeof msg.params?.protocolVersion === "string" ? msg.params.protocolVersion : "";
      return reply({
        protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: "videos-factory", title: "VideosFactory", version: "1.0.0" },
        instructions:
          "VideosFactory dashboard. Call get_started first: it returns the working instructions and what exists. Before making any video, call get_production_brief for the project and treat its style contract as binding. To help a person set up or describe a project, call project_setup_guide.",
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      // A creator's token sees only the tools it may call (features/creators).
      return reply({
        tools: tools.filter((t) => !actor.creatorId || isCreatorTool(t.name)).map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
      });
    case "prompts/list":
      return reply({ prompts: prompts.map(({ name, title, description, arguments: args }) => ({ name, title, description, arguments: args })) });
    case "prompts/get": {
      const prompt = prompts.find((p) => p.name === msg.params?.name);
      if (!prompt) return error(-32602, `Unknown prompt: ${String(msg.params?.name)}`);
      const given = (msg.params?.arguments ?? {}) as Record<string, string>;
      return reply({ description: prompt.description, messages: [{ role: "user", content: { type: "text", text: prompt.text(given) } }] });
    }
    case "tools/call": {
      const tool = tools.find((t) => t.name === msg.params?.name);
      if (!tool) return error(-32602, `Unknown tool: ${String(msg.params?.name)}`);
      try {
        const args = (msg.params?.arguments as Args) ?? {};
        await checkCreatorTool(env, actor, tool.name, args);
        const out = await tool.run(env, args, actor);
        return reply({ content: typeof out === "string" ? [{ type: "text", text: out }] : out });
      } catch (err) {
        // Tool failures go back as results so the model can read them and adjust.
        const message = err instanceof AppError ? err.message : "The server hit an unexpected error running this tool.";
        if (!(err instanceof AppError)) console.error("mcp tool error", tool.name, err);
        return reply({ content: [{ type: "text", text: message }], isError: true });
      }
    }
    default:
      return error(-32601, `Method not found: ${msg.method}`);
  }
}

export const mcp = new Hono<{ Bindings: Env }>();

mcp.all("/", async (c) => {
  const unauthorized = (message: string) =>
    c.json({ jsonrpc: "2.0", id: null, error: { code: -32001, message } }, 401, { "WWW-Authenticate": 'Bearer realm="videos-factory"' });

  const header = c.req.header("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return unauthorized("Send an access token: Authorization: Bearer <token>. Create one in the dashboard under Claude.");
  const row = await findAccessToken(c.env, token);
  if (!row) return unauthorized("That access token is not valid or was revoked.");

  if (c.req.method !== "POST") return c.json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Use POST." } }, 405, { Allow: "POST" });

  let payload: unknown;
  try {
    payload = await c.req.json();
  } catch {
    return c.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, 400);
  }
  c.executionCtx.waitUntil(touchAccessToken(c.env, row.id));

  // A token that works for a creator reaches only that creator's work.
  const actor: Actor =
    row.owner_kind === "creator" && row.owner_id
      ? { kind: "claude", id: row.id, name: `Claude (${row.name})`, origin: publicOrigin(c.req.raw), creatorId: row.owner_id }
      : { kind: "claude", id: row.id, name: `Claude (${row.name})`, origin: publicOrigin(c.req.raw) };
  if (Array.isArray(payload)) {
    const replies = (await Promise.all(payload.map((m) => handle(c.env, actor, m as RpcRequest)))).filter(Boolean);
    return replies.length ? c.json(replies) : c.body(null, 202);
  }
  const reply = await handle(c.env, actor, payload as RpcRequest);
  return reply ? c.json(reply) : c.body(null, 202);
});
