// The shape of an MCP tool as the server runs it: a name, a description and a JSON schema for
// its arguments (all three are what tools/list sends), and run(), which returns Markdown text or
// content blocks.
import type { Actor, Env } from "../platform/env";

export type Args = Record<string, unknown>;
export type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
export interface Tool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  run: (env: Env, args: Args, actor: Actor) => Promise<Content[] | string>;
}
