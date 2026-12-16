// Read one "## " section out of a markdown document (the project instructions).
// Used by the Worker and by the dashboard, so both agree on what a section is.

export const SCRIPT_WRITING_SECTION = "Script writing";
// Where a project records the global rules it overrides, one line each, naming the skill.
export const OVERRIDES_SECTION = "Overrides";

export function sectionBody(md: string, heading: string): string {
  const lines = md.split("\n");
  const want = heading.trim().toLowerCase();
  let fence = false;
  let start = -1;
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*```/.test(lines[i])) fence = !fence;
    const m = !fence && /^##\s+(.+?)\s*$/.exec(lines[i]);
    if (!m) continue;
    if (start >= 0) {
      end = i;
      break;
    }
    if (m[1].toLowerCase() === want) start = i + 1;
  }
  return start < 0 ? "" : lines.slice(start, end).join("\n").trim();
}
