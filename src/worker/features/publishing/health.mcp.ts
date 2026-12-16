// MCP tool of channel health: a session checks a channel (or a project's channels) before
// publishing to it. Listed in mcp/registry.ts.
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { findProject } from "../projects";
import { channelHealthReport } from "./health.markdown";
import { getChannelHealth, listChannelHealth } from "./health.service";

export const channelHealthTool: Tool = {
  name: "get_channel_health",
  description:
    "Whether a connected channel is safe to publish to: green, amber or red with the reason, its monetization status, strikes and policy warnings, uploads in the last 24 h and 7 days against its pace limit, how similar its recent scripts are, and how many posted videos had WARN verdicts. Call it before publishing or scheduling a video, with the project (all its channels) or one channel id.",
  inputSchema: obj({ project: S("Project id, slug or exact name. Lists all its channels."), channel: S("One channel's id (social account id).") }),
  run: async (env, a) => {
    if (typeof a.channel === "string" && a.channel) return channelHealthReport([await getChannelHealth(env, a.channel)]);
    const project = a.project ? await findProject(env, a.project) : null;
    return channelHealthReport(await listChannelHealth(env, project?.id));
  },
};
