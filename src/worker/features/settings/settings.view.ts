// What the Claude page receives: the MCP address, the instructions and the live tokens (never
// a token itself after it was created). The types are in shared/contracts/settings.ts.
import type { AccessTokenView, ClaudeConnectionView } from "../../../../shared/contracts/settings";
import type { AccessTokenRow } from "./settings.repo";

const accessTokenView = (t: AccessTokenRow): AccessTokenView => ({
  id: t.id,
  name: t.name,
  prefix: t.prefix,
  created_at: t.created_at,
  last_used_at: t.last_used_at,
  owner_id: t.owner_id ?? null,
  owner_name: t.owner_name ?? null,
});

export const claudeConnectionView = (
  origin: string,
  c: { instructions: string; defaultInstructions: string; tokens: AccessTokenRow[] },
): ClaudeConnectionView => ({
  mcpUrl: `${origin}/mcp`,
  instructions: c.instructions,
  defaultInstructions: c.defaultInstructions,
  tokens: c.tokens.map(accessTokenView),
});
