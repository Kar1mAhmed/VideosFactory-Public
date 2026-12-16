// Which tasks the page shows: by person ("" everyone, "me", "none" for unassigned, or a person's
// id) and by words in the title or description; and a one-line preview of a Markdown description.
import type { TaskView } from "../../../../shared/contracts/tasks";

export function filterTasks(tasks: TaskView[], who: string, query: string, meId: string): TaskView[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return tasks.filter((t) => {
    if (who === "me" && t.assignee?.id !== meId) return false;
    if (who === "none" && t.assignee) return false;
    if (who && who !== "me" && who !== "none" && t.assignee?.id !== who) return false;
    const text = `${t.title} ${t.description}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** The first line of the description with Markdown marks removed, for the row. */
export function descriptionPreview(description: string): string {
  const line = description.split("\n").find((l) => l.trim()) ?? "";
  return line
    .replace(/^\s*(#{1,6}|[-*+]|\d+\.)\s+/, "")
    .replace(/[*_`~]/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .trim();
}

/** Who a new task from the quick-add box is for: the person picked in the filter, else nobody. */
export const quickAddAssignee = (who: string, meId: string): string | null => (who === "me" ? meId : who && who !== "none" ? who : null);
