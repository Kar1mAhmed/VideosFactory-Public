// MCP tools of settings: the API keys added on the Configuration page, and the credit left on
// each ElevenLabs key. Listed in mcp/registry.ts. Reading one key's value (get_api_key) is a
// project tool: projects.mcp.ts.
import { KEY_FLAGS } from "../../../../shared/contracts/settings";
import { PROJECT, S, obj } from "../../mcp/schema";
import type { Tool } from "../../mcp/types";
import { text } from "../../platform/validate";
import { elevenLabsCredits, findProject, listKeysWithProjects } from "../projects";
import { creditsMarkdown } from "./credits.markdown";
import { FLAG_LABELS, creditLine } from "./credits.rules";
import { flagKey, latestChecks } from "./credits.service";
import { CLAUDE_PROVIDERS, PROVIDERS, envFallbackOf } from "./keys.rules";
import { keyView } from "./keys.view";

export const listApiKeysTool: Tool = {
  name: "list_api_keys",
  description:
    "The API keys added on the dashboard's Configuration page, by service: each key's name, whether it is the default, which projects use it, and for ElevenLabs the credits left at the last check. Values are not shown here; get one with `get_api_key`.",
  inputSchema: obj({}),
  run: async (env) => {
    const [list, checks] = await Promise.all([listKeysWithProjects(env), latestChecks(env)]);
    const keys = list.map((k) => keyView(k.row, k.projects, checks.get(k.row.id) ?? null));
    const out = CLAUDE_PROVIDERS.map((id) => {
      const p = PROVIDERS[id];
      const of = keys.filter((k) => k.provider === id);
      const fallback = envFallbackOf(env, id) ? " The server secret is the fallback when a project has no key." : "";
      return `## ${p.label} (\`${id}\`)\n\n${of.length ? of.map((k) => `- **${k.name}** (\`${k.id}\`, ends ${k.hint})${k.isDefault ? ", default" : ""}: used by ${k.projects.map((x) => x.name).join(", ") || "no project"}${k.notes ? `. ${k.notes}` : ""}${k.credit ? `. ${creditLine(k.credit)}` : ""}`).join("\n") : "No keys added."}${fallback}`;
    });
    return out.join("\n\n");
  },
};

export const keyCreditTools: Tool[] = [
  {
    name: "check_key_credits",
    description:
      "How many credits each ElevenLabs key has left, asked from ElevenLabs now: plan, credits left of the quota, when the credits reset (free plans monthly from sign-up, paid plans at each payment), the day they run out at this period's pace, and any problem a session reported. Call it before a big batch of voiceovers or sound effects, or when a key fails, to choose a key that can cover the job.",
    inputSchema: obj({}),
    run: async (env) => creditsMarkdown(await elevenLabsCredits(env, { refresh: true })),
  },
  {
    name: "report_key_problem",
    description: `Flag an ElevenLabs key that failed while you used it, so other sessions and the team see it on the Configuration page and skip it: ${KEY_FLAGS.map((f) => `\`${f}\` (${FLAG_LABELS[f].toLowerCase()})`).join(", ")}. Quote what ElevenLabs answered in the note. The flag clears by itself when a check shows the credits came back, or when a person clears it. Then call check_key_credits to pick another key, and tell the person.`,
    inputSchema: obj(
      {
        key: S("The key's name or id, from list_api_keys or get_api_key"),
        problem: { type: "string", enum: KEY_FLAGS, description: "What went wrong" },
        note: S("What the service answered, in one line, e.g. quota_exceeded: 120 credits left, 900 needed"),
        project: PROJECT,
      },
      ["key", "problem"],
    ),
    run: async (env, a, actor) => {
      const keys = await elevenLabsCredits(env, { refresh: false });
      const asked = text(a.key, 80).toLowerCase();
      const key = keys.find((k) => k.id === asked || k.name.toLowerCase() === asked);
      if (!key) return `No ElevenLabs key "${text(a.key, 80)}". Keys: ${keys.map((k) => k.name).join(", ") || "none"}.`;
      const project = a.project ? await findProject(env, a.project) : null;
      await flagKey(env, { id: key.id, problem: a.problem, note: a.note, projectId: project?.id ?? null }, actor);
      return `Flagged **${key.name}**. The team sees it on Settings, Configuration.\n\n${creditsMarkdown(await elevenLabsCredits(env, { refresh: false }))}`;
    },
  },
];
