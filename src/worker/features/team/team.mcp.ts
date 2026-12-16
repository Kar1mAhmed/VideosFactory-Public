// MCP tools of team: the people in the workspace. Listed in mcp/registry.ts.
import { obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { listTeam } from "./team.service";

export const listTeamTool: Tool = {
  name: "list_team",
  description: "The people in the workspace, for naming a project's owner: name, id, role and whether they are active.",
  inputSchema: obj({}),
  run: async (env) => {
    const people = await listTeam(env);
    return people.map((u) => `- **${u.name}** (\`${u.id}\`), ${u.role}${u.is_active ? "" : ", no longer active"}`).join("\n") || "No one yet.";
  },
};
