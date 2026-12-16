// MCP tools of analytics: how a project's posted videos performed. Listed in mcp/registry.ts.
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { findProject } from "../projects";
import { performanceReport } from "./analytics.markdown";

export const performanceTool: Tool = {
  name: "get_performance",
  description:
    "How one project's posted videos performed: views, % watched, average view time, engagement, length, opening line, and the video and source ids, most viewed first. Use it to learn what works before planning new videos, or when asked what works.",
  inputSchema: obj({ project: S("Project id or slug"), limit: { type: "integer", description: "How many videos to list. Default 50." } }, ["project"]),
  run: async (env, a) => {
    const p = await findProject(env, a.project);
    return performanceReport(env, p.id, p.name, typeof a.limit === "number" ? Math.min(Math.max(1, a.limit), 500) : 50);
  },
};
