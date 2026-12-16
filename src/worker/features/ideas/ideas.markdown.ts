// The ideas board as Claude reads it: the rule every session gets (in get_started), one line
// per idea in a list, and one idea with its thread.
import type { IdeaDetail, IdeaView } from "../../../../shared/contracts/ideas";
import { STATUS_WORD } from "./ideas.rules";

export const IDEA_RULE =
  "The team keeps an ideas board: reels someone saw and wants made later, each with a number, a link, pictures, a description, a status and who is working on it. When the person asks you to work on an idea, read it with `get_idea`, claim it with `claim_idea` before you start (it then shows their name), leave what you learn with `add_idea_note`, and when it has become something (a style, a project, a video) mark it done with `set_idea_status` and say what it became. Never claim or change an idea someone else is working on; leave a note instead. When the person shows you a reel and says to keep it for later, add it with `add_idea`.";

export function ideaLine(i: IdeaView): string {
  const who = i.status === "in_progress" && i.assigneeName ? ` — ${i.assigneeName}` : "";
  return `- **#${i.number} ${i.title}** (${STATUS_WORD[i.status]}${who}${i.platform ? `, ${i.platform}` : ""}${i.imageCount ? `, ${i.imageCount} picture${i.imageCount > 1 ? "s" : ""}` : ""}${i.noteCount ? `, ${i.noteCount} note${i.noteCount > 1 ? "s" : ""}` : ""})${i.url ? ` ${i.url}` : ""}${i.tags.length ? ` Tags: ${i.tags.join(", ")}.` : ""}`;
}

export function ideaMarkdown(d: IdeaDetail): string {
  const i = d.idea;
  const lines = [
    `# Idea #${i.number}: ${i.title}`,
    "",
    `- Status: **${STATUS_WORD[i.status]}**${i.assigneeName && i.status !== "open" && i.status !== "dropped" ? ` (${i.assigneeName}${i.claimedAt ? `, since ${i.claimedAt.slice(0, 10)}` : ""})` : ""}`,
    i.url ? `- Link: ${i.url}${i.platform ? ` (${i.platform})` : ""}` : "- Link: none",
    `- Added ${i.createdAt.slice(0, 10)}${i.createdByName ? ` by ${i.createdByName}` : ""}`,
    i.tags.length ? `- Tags: ${i.tags.join(", ")}` : "",
    i.result ? `- Became: ${i.result}` : "",
    i.dropReason ? `- Dropped because: ${i.dropReason}` : "",
    "",
    "## Description",
    "",
    i.description || "(none)",
  ];
  if (d.notes.length) {
    lines.push("", "## Thread", "");
    for (const n of d.notes)
      lines.push(
        n.kind === "event"
          ? `- _${n.createdAt.slice(0, 16).replace("T", " ")}: ${n.body}_`
          : `- ${n.createdAt.slice(0, 16).replace("T", " ")} **${n.authorName}**: ${n.body}`,
      );
  }
  return lines.filter((l, k, a) => l !== "" || a[k - 1] !== "").join("\n");
}
