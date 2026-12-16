// MCP tools of skills: the global skills: list, read, save. Listed in mcp/registry.ts.
import { json } from "../../mcp/format";
import { S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { optionalString, text } from "../../platform/validate";
import { listSkills, loadSkill, saveOrCreateSkill } from "./skills.service";
import { skillListItem, skillView } from "./skills.view";

export const skillTools: Tool[] = [
  {
    name: "list_skills",
    description: "List the global skills (the rules every project follows).",
    inputSchema: obj({}),
    run: async (env) =>
      json(
        (await listSkills(env))
          .map((r) => skillListItem(r))
          .map((s) => ({ slug: s.slug, name: s.name, description: s.description, enabled: s.isEnabled, version: s.version, words: s.words })),
      ),
  },
  {
    name: "get_skill",
    description: "Read one global skill in full.",
    inputSchema: obj({ skill: S("Skill slug or id") }, ["skill"]),
    run: async (env, a) => {
      const s = skillView(await loadSkill(env, text(a.skill, 80)));
      return `# ${s.name} (\`${s.slug}\`, version ${s.version})\n\n${s.description}\n\n${s.body}`;
    },
  },
  {
    name: "save_skill",
    description:
      "Create a global skill, or save a new version of an existing one (pass its slug). Use it when a lesson should apply to every project from now on.",
    inputSchema: obj(
      {
        skill: S("Existing skill slug or id; omit to create"),
        name: S("Name"),
        description: S("One line on when to read it"),
        body: S("Markdown"),
        note: S("What changed and why"),
      },
      ["body"],
    ),
    run: async (env, a, actor) => {
      const saved = await saveOrCreateSkill(
        env,
        text(a.skill, 80),
        { name: optionalString(a.name), description: optionalString(a.description), body: String(a.body), note: text(a.note, 300) },
        actor,
      );
      return json({ slug: saved.skill.slug, name: saved.skill.name, version: saved.skill.current_version });
    },
  },
];
