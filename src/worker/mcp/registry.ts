// Every MCP tool, in the order tools/list returns them. The order is part of the contract
// (tests/contract/__snapshots__/mcp-tools.json): add a new tool where it belongs and update
// the snapshot on purpose.
import { getActivityTool, logActivityTool } from "../features/activity/activity.mcp";
import { performanceTool } from "../features/analytics/analytics.mcp";
import { videoStatsTools } from "../features/analytics/video-stats.mcp";
import { getStartedTool, productionBriefTool } from "../features/brief/brief.mcp";
import { communityTools } from "../features/community/community.mcp";
import { componentTools } from "../features/components/components.mcp";
import { footageTools } from "../features/footage/footage.mcp";
import { ideaTools } from "../features/ideas/ideas.mcp";
import { imageTools } from "../features/images/images.mcp";
import { getVideoTool, mediaTools } from "../features/media/media.mcp";
import { getApiKeyTool, listProjectsTool, projectTools } from "../features/projects/projects.mcp";
import { channelHealthTool } from "../features/publishing/health.mcp";
import { platformRuleTools } from "../features/publishing/platform-rules.mcp";
import { publicationTools } from "../features/publishing/publications.mcp";
import { storageCleanupTool } from "../features/publishing/storage-cleanup.mcp";
import { scriptTools } from "../features/scripts/scripts.mcp";
import { keyCreditTools, listApiKeysTool } from "../features/settings/settings.mcp";
import { skillTools } from "../features/skills/skills.mcp";
import { audioFolderTools } from "../features/sounds/audio-folder.mcp";
import { soundTools } from "../features/sounds/sounds.mcp";
import { sourceTools } from "../features/sources/sources.mcp";
import { styleTools, styleVersionTools } from "../features/styles/styles.mcp";
import { taskTools } from "../features/tasks/tasks.mcp";
import { listTeamTool } from "../features/team/team.mcp";
import { searchVoicesTool, voiceoverJobTools } from "../features/voice/voice.mcp";
import type { Tool } from "./types";

export const tools: Tool[] = [
  getStartedTool,
  listProjectsTool,
  productionBriefTool,
  performanceTool,
  ...videoStatsTools,
  channelHealthTool,
  ...publicationTools,
  storageCleanupTool,
  ...projectTools,
  ...scriptTools,
  ...sourceTools,
  ...componentTools,
  ...ideaTools,
  ...taskTools,
  ...imageTools,
  ...styleTools,
  ...soundTools,
  ...audioFolderTools,
  ...mediaTools,
  ...skillTools,
  listTeamTool,
  searchVoicesTool,
  listApiKeysTool,
  getApiKeyTool,
  ...keyCreditTools,
  getVideoTool,
  ...footageTools,
  ...voiceoverJobTools,
  ...styleVersionTools,
  ...platformRuleTools,
  getActivityTool,
  logActivityTool,
  ...communityTools,
];
