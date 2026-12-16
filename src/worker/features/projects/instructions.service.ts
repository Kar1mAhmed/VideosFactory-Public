// The project instructions: editing one section (or appending) without resending the whole
// document, and the project's confirmed overrides of the global rules (its `## Overrides`
// lines and the values its style overrides), which every brief and get_script_work show.
import { OVERRIDES_SECTION, sectionBody } from "../../../../shared/domain/sections";
import { styleOverrides } from "../../../../shared/domain/style";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { loadStyle } from "../styles";
import { MAX_INSTRUCTIONS, editInstructionSections } from "./instructions.rules";
import type { ProjectRow } from "./projects.repo";
import { findProject, updateProject } from "./projects.service";

/** Set, remove or append one section, within the length limit, recorded and logged. */
export async function editProjectInstructions(env: Env, input: { project: unknown; mode: unknown; heading: unknown; body: unknown; note: unknown }, actor: Actor): Promise<ProjectRow> {
  const before = await findProject(env, input.project);
  const mode = input.mode === "remove_section" || input.mode === "append" ? input.mode : "set_section";
  const next = editInstructionSections(before.custom_instructions, { mode, heading: text(input.heading, 120), body: typeof input.body === "string" ? input.body : "" });
  if (next.length > MAX_INSTRUCTIONS) throw fail(400, "The project instructions would be longer than 20,000 characters. Shorten them.");
  const note = text(input.note, 300) || `${mode.replace("_", " ")}${input.heading ? `: ${text(input.heading, 80)}` : ""}`;
  const row = await updateProject(env, { id: before.id, changes: { customInstructions: next }, note }, actor);
  await logActivity(env, actor, { action: "saved", entityType: "project", entityId: row.id, projectId: row.id, summary: `Edited the instructions of ${row.name}${input.heading ? ` (${text(input.heading, 80)})` : ""}` });
  return row;
}

/** The project's confirmed overrides, one Markdown list line each: its `## Overrides` lines, then the values its style overrides. */
export async function projectOverrides(env: Env, project: Pick<ProjectRow, "custom_instructions" | "style_id">): Promise<string[]> {
  const lines: string[] = [];
  for (const l of sectionBody(project.custom_instructions, OVERRIDES_SECTION).split("\n")) {
    if (/^\s*[-*]\s+\S/.test(l)) lines.push("- " + l.replace(/^\s*[-*]\s+/, ""));
  }
  if (project.style_id) {
    const style = await loadStyle(env, project.style_id).catch(() => null);
    if (style) for (const o of styleOverrides(style.package.tokens)) lines.push(`- Style ${style.style.name}: ${o}`);
  }
  return lines;
}
