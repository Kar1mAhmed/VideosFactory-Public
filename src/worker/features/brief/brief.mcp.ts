// MCP tools of brief: the session's starting point (get_started) and the production brief. Listed in mcp/registry.ts.
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { defaultClaudeInstructions } from "../../seed";
import { ANALYTICS_RULE } from "../analytics";
import { COMMUNITY_RULE } from "../community";
import { componentLibrarySection } from "../components";
import { IDEA_RULE } from "../ideas";
import { imageLibrarySection } from "../images";
import { OUTPUT_RULE } from "../media";
import { findProject, listProjects } from "../projects";
import { SCRIPT_RULE } from "../scripts";
import { claudeInstructions } from "../settings";
import { listSkills } from "../skills";
import { soundLibrarySection } from "../sounds";
import { SOURCE_RULE } from "../sources";
import { listStyles } from "../styles";
import { briefMarkdown } from "./brief.markdown";
import { loadBrief } from "./brief.service";

export const getStartedTool: Tool = {
  name: "get_started",
  description: "Read this first in every session. Returns the working instructions plus the current projects, library styles and global skills.",
  inputSchema: obj({}),
  run: async (env, _args, actor) => {
    // With a creator's token, only that creator's projects and styles.
    const [instructions, projects, styles, skills, soundSection, imageSection, componentSection] = await Promise.all([
      claudeInstructions(env, defaultClaudeInstructions()),
      listProjects(env, actor.creatorId),
      listStyles(env, "library", actor.creatorId),
      listSkills(env, { enabledOnly: true }),
      soundLibrarySection(env),
      imageLibrarySection(env),
      componentLibrarySection(env),
    ]);
    return [
      instructions,
      "## Projects\n\n" +
        (projects.map((p) => `- **${p.name}** (\`${p.slug}\`, id \`${p.id}\`): ${p.status}, ${p.language}, style ${p.style_name ?? "none"}`).join("\n") ||
          "None yet."),
      "## Library styles\n\n" + (styles.map((s) => `- **${s.name}** (\`${s.slug}\`, v${s.current_version}): ${s.summary}`).join("\n") || "None yet."),
      "## Global skills\n\n" + (skills.map((s) => `- **${s.name}** (\`${s.slug}\`): ${s.description}`).join("\n") || "None yet."),
      soundSection,
      imageSection,
      componentSection,
      `## Scripts come first\n\n${SCRIPT_RULE}`,
      `## Recording the work\n\n${OUTPUT_RULE}`,
      `## Keeping the source\n\n${SOURCE_RULE}`,
      `## Ideas board\n\n${IDEA_RULE}`,
      `## Community\n\n${COMMUNITY_RULE}`,
      `## Analytics\n\n${ANALYTICS_RULE}`,
    ].join("\n\n");
  },
};

export const productionBriefTool: Tool = {
  name: "get_production_brief",
  description:
    "Everything needed to make a video for one project, in one document: project settings and instructions, the project's full style package (binding contract, tokens, theme module, guides, example frames), the catalogue of components its videos may use, and the global skills. Call it before planning any video.",
  inputSchema: obj(
    {
      project: S("Project id or slug"),
      include_skills: { type: "boolean", description: "Leave out the global skills if you already read them this session. Default true." },
    },
    ["project"],
  ),
  run: async (env, a) => briefMarkdown(await loadBrief(env, (await findProject(env, a.project)).id, a.include_skills !== false)),
};
