// MCP tools of activity: the dashboard's activity feed: read it and leave a note. Listed in mcp/registry.ts.
import { N, S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { findProject } from "../projects";
import { leaveNote, recentActivity } from "./activity.service";

export const getActivityTool: Tool = {
  name: "get_activity",
  description: "The recent activity in the dashboard, newest first: who created, saved or changed what. Pass a project to see only that project.",
  inputSchema: obj({ project: S("Project id, slug or exact name. Leave out for everything."), limit: N("How many, 1 to 100. Default 30.") }),
  run: async (env, a) => {
    const project = a.project ? await findProject(env, a.project) : null;
    const lines = await recentActivity(env, { projectId: project?.id ?? null, limit: a.limit });
    return lines.map((r) => `- ${r.created_at.slice(0, 16).replace("T", " ")} UTC, ${r.actor_name}: ${r.summary}`).join("\n") || "Nothing yet.";
  },
};

export const logActivityTool: Tool = {
  name: "log_activity",
  description: "Leave a one-line note in the dashboard's activity feed, e.g. what you finished or what is blocking you.",
  inputSchema: obj({ summary: S("One line"), project: S("Project id or slug, if it concerns one") }, ["summary"]),
  run: async (env, a, actor) => {
    const project = a.project ? await findProject(env, a.project) : null;
    await leaveNote(env, { summary: a.summary, projectId: project?.id ?? null }, actor);
    return "Logged.";
  },
};
