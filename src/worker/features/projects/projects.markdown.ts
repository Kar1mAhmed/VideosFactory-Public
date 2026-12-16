// A project as the Markdown documents Claude reads: the project document (get_project,
// project_setup_guide), the one-line setup status that ends every save, and which source wins
// (the priority rule with the project's confirmed overrides), written into every brief and get_script_work.
import { brandingMarkdown } from "../../../../shared/domain/branding";
import { OVERRIDES_SECTION } from "../../../../shared/domain/sections";
import { voiceProviderOf } from "../../../../shared/domain/voice";
import { wordCount } from "../../platform/format";
import type { ProjectFacts } from "./edits.service";
import { instructionSections } from "./instructions.rules";
import type { ProjectRow } from "./projects.repo";
import { brandingOf, settingsOf } from "./settings.rules";
import { projectSetup } from "./setup.rules";

/** "Setup: 7 of 12 filled. Still empty: …" */
export const savedLine = (row: ProjectRow): string => {
  const setup = projectSetup(row);
  const left = setup.items.filter((i) => !i.done).map((i) => i.label);
  return `Setup: ${setup.done} of ${setup.total} filled.${left.length ? ` Still empty: ${left.join(", ")}.` : " Nothing is empty."}`;
};

function factLines(row: ProjectRow, facts: ProjectFacts, origin: string): string {
  const s = settingsOf(row);
  const { style, key, videos } = facts;
  const videoCount = videos.reduce((n, v) => n + v.n, 0);
  return [
    `- Project id: \`${row.id}\` (slug \`${row.slug}\`). Either one, or the name, works in every tool.`,
    `- Status: ${row.status}`,
    `- Language: ${row.language}`,
    `- Owner: ${row.owner_name ?? "unassigned"}`,
    `- Created by ${row.created_by_name ?? "someone no longer here"} on ${row.created_at.slice(0, 10)}, last changed ${row.updated_at.slice(0, 16).replace("T", " ")}`,
    style ? `- Style: ${style.name}, version ${style.current_version} (style id \`${style.id}\`, the project's own copy)` : "- Style: none",
    `- Target length: ${s.videoLengthSec} seconds, ${s.postsPerDay} a day`,
    voiceProviderOf(row.language, s) === "modal"
      ? `- Voice: our voice models on Modal (voice \`${s.localVoice || "language default"}\`), made with generate_voiceover`
      : s.voiceId
        ? `- Voice: ElevenLabs, ${s.voiceName || "unnamed"} (\`${s.voiceId}\`), model \`${s.voiceModel}\`, stability ${s.voiceStability}, similarity ${s.voiceSimilarity}`
        : "- Voice: ElevenLabs, voice not chosen",
    `- ElevenLabs key: ${key ? `${key.name} (${key.why})` : "none added"}`,
    `- Made so far: ${videoCount} video${videoCount === 1 ? "" : "s"}${videoCount ? ` (${videos.map((v) => `${v.n} ${v.status}`).join(", ")})` : ""}, ${facts.voiceovers} voiceovers`,
    `- Recorded changes: ${facts.history}`,
    origin ? `- In the dashboard: ${origin}/projects/${row.id}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/** The project as it is filled in, with what is still empty. */
export function projectDocument(row: ProjectRow, facts: ProjectFacts, origin: string): string {
  const s = settingsOf(row);
  const setup = projectSetup(row);
  const words = wordCount(row.custom_instructions);
  const sections = instructionSections(row.custom_instructions);
  const out: string[] = [];
  out.push(`# Project: ${row.name}`);
  out.push(factLines(row, facts, origin));
  const field = (title: string, value: string) => out.push(`## ${title}\n\n${value.trim() || "_Empty._"}`);
  field("Description", row.description);
  field("Channel concept", s.concept);
  field("Audience", s.audience);
  field("Tone", s.tone);
  field("Recurring topics", s.pillars.map((p) => `- ${p}`).join("\n"));
  field("Voice direction", s.voiceDirection);
  out.push(`## Branding\n\n${brandingMarkdown(brandingOf(row))}`);
  out.push(`## Project instructions\n\n${words} words${sections.length ? `, sections: ${sections.join(", ")}` : ""}. The text between the lines is the document itself.\n\n---\n\n${row.custom_instructions.trim() || "_Empty._"}\n\n---`);
  out.push(`## Setup: ${setup.done} of ${setup.total} filled\n\n${setup.items.map((i) => `- [${i.done ? "x" : " "}] ${i.label}${i.done ? "" : `: ${i.hint}`}`).join("\n")}`);
  return out.join("\n\n");
}

// ---------------- which source wins ----------------
// The one home of the priority rule. Written by code into every brief and into get_script_work,
// so every session reads it next to the project's confirmed overrides.
const PRIORITY_RULE =
  "Global skills and the server's rules are the defaults for every project. A project can override any of them for itself: when they disagree, the project wins, in this order: the project's settings (length, voice, voice direction, tone, audience), then the project's instructions, then the project's style, then the global skills, then your own judgement. If the project's instructions contradict its own style, ask. Overrides listed under Project overrides are confirmed by a person: follow them without asking. Any other conflict you notice between the project and a global rule is not confirmed yet: before relying on it, ask the person whether the project's version is intended. If they say yes, add it as one line to the project instructions' `## " +
  OVERRIDES_SECTION +
  "` section with `edit_project_instructions`, naming the skill and the rule (for example `- Sound design: effects 6–9 dB under the voice`), so the next session finds it confirmed; if they say no, fix the project's text. When nobody can answer (a request of kind full), follow the project and name the unconfirmed conflict in the video's notes and in `log_activity`. Write only differences into a project; never copy a global value into it just to restate it.";

/** "Which source wins": the priority rule, then the project's confirmed overrides (from projectOverrides()). */
export function overridesSection(overrides: string[]): string {
  const list = overrides.length ? overrides.join("\n") : "None yet. Every global rule applies as written.";
  return `## Which source wins\n\n${PRIORITY_RULE}\n\n### Project overrides (confirmed)\n\n${list}`;
}
