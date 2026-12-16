// JSON-RPC to /mcp with a real access token, created through the admin API.
import { api, apiOk, str, type JsonObject, type JsonValue } from "./http";
import { signIn } from "./auth";

let cachedToken: string | null = null;
let nextId = 1;

/** Creates a Claude access token through POST /api/claude/tokens (once per test file). */
export async function mcpToken(name = "Test session"): Promise<string> {
  if (cachedToken) return cachedToken;
  const admin = await signIn("admin");
  const created = await apiOk("POST", "/api/claude/tokens", { cookie: admin, body: { name } });
  cachedToken = str(created.token);
  return cachedToken;
}

export interface RpcResponse {
  status: number;
  body: JsonObject | JsonValue[] | null;
  headers: Headers;
}

/** Sends one raw JSON-RPC payload (or anything else) to /mcp. */
export async function mcpRaw(payload: unknown, options: { token?: string | null; method?: string } = {}): Promise<RpcResponse> {
  const token = options.token === undefined ? await mcpToken() : options.token;
  const headers: Record<string, string> = {};
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await api(options.method ?? "POST", "/mcp", { headers, body: payload === undefined ? undefined : payload });
  return { status: res.status, headers: res.headers, body: res.text ? (JSON.parse(res.text) as JsonObject | JsonValue[]) : null };
}

/** A JSON-RPC request; returns the whole response object ({ jsonrpc, id, result } or { error }). */
export async function mcpRequest(method: string, params?: JsonObject): Promise<JsonObject> {
  const res = await mcpRaw({ jsonrpc: "2.0", id: nextId++, method, ...(params ? { params } : {}) });
  if (!res.body || Array.isArray(res.body)) throw new Error(`MCP ${method} returned ${res.status} without an object body`);
  return res.body;
}

export interface ToolResult {
  /** All text parts joined with blank lines. */
  text: string;
  isError: boolean;
  content: JsonValue[];
}

/** Calls one MCP tool and returns its text. A JSON-RPC error (unknown tool) throws. */
export async function mcpCall(tool: string, args: JsonObject = {}): Promise<ToolResult> {
  const res = await mcpRequest("tools/call", { name: tool, arguments: args });
  if (res.error) throw new Error(`MCP error calling ${tool}: ${JSON.stringify(res.error)}`);
  const result = res.result as JsonObject;
  const content = (result.content ?? []) as JsonValue[];
  const text = content
    .map((c) => (c && typeof c === "object" && !Array.isArray(c) && c.type === "text" ? String(c.text) : ""))
    .filter(Boolean)
    .join("\n\n");
  return { text, isError: result.isError === true, content };
}

/** Calls a tool and fails the test if it returned an error result. */
export async function mcpOk(tool: string, args: JsonObject = {}): Promise<string> {
  const r = await mcpCall(tool, args);
  if (r.isError) throw new Error(`${tool} failed: ${r.text}`);
  return r.text;
}

/** The ids with a given prefix (e.g. "scr") that a tool's Markdown mentions, in order. */
export function idsIn(text: string, prefix: string): string[] {
  return [...new Set([...text.matchAll(new RegExp(`\\b${prefix}_[a-z0-9]{14}\\b`, "g"))].map((m) => m[0]))];
}
