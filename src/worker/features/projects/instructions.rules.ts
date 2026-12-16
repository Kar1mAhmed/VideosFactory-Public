// Pure rules of the project instructions document: its "## " sections, and editing one
// section (or appending) without resending the whole document.
import { fail } from "../../platform/errors";

export const MAX_INSTRUCTIONS = 20000;

type InstructionEdit = { mode: "set_section" | "remove_section" | "append"; heading?: string; body?: string };

// Replace, add or remove one "## " section of the project instructions, or
// append text, without resending the whole document.
export function editInstructionSections(md: string, op: InstructionEdit): string {
  const body = (op.body ?? "").trim();
  if (op.mode === "append") {
    if (!body) throw fail(400, "Give the text to append.");
    return (md.trim() ? md.trim() + "\n\n" : "") + body + "\n";
  }
  const heading = (op.heading ?? "").replace(/^#+\s*/, "").trim();
  if (!heading) throw fail(400, "Give the section heading.");
  const lines = md.split("\n");
  const starts = sectionStarts(lines);
  const idx = starts.findIndex((x) => x.title.toLowerCase() === heading.toLowerCase());
  if (op.mode === "remove_section") {
    if (idx < 0) throw fail(404, `The instructions have no section called "${heading}". Sections: ${starts.map((x) => x.title).join(", ") || "none"}.`);
    lines.splice(starts[idx].at, (starts[idx + 1]?.at ?? lines.length) - starts[idx].at);
    return lines.join("\n").trim() + "\n";
  }
  if (!body) throw fail(400, "Give the section body.");
  const block = [`## ${idx >= 0 ? starts[idx].title : heading}`, "", body, ""];
  if (idx < 0) return (md.trim() ? md.trim() + "\n\n" : "") + block.join("\n");
  lines.splice(starts[idx].at, (starts[idx + 1]?.at ?? lines.length) - starts[idx].at, ...block);
  return lines.join("\n").trim() + "\n";
}

/** Where each "## " heading starts, skipping headings inside ``` fences. */
function sectionStarts(lines: string[]): { at: number; title: string }[] {
  let fence = false;
  const starts: { at: number; title: string }[] = [];
  lines.forEach((line, i) => {
    if (/^\s*```/.test(line)) fence = !fence;
    const m = !fence && /^##\s+(.+?)\s*$/.exec(line);
    if (m) starts.push({ at: i, title: m[1] });
  });
  return starts;
}

/** The "## " headings of the document, as a session sees them (fences not skipped). */
export const instructionSections = (md: string) => [...md.matchAll(/^##\s+(.+?)\s*$/gm)].map((m) => m[1]);
