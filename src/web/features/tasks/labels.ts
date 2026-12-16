// What a task's priority and status are called and how they look.
import type { TaskPriority, TaskStatus } from "../../../../shared/contracts/tasks";
import type { StatusTone } from "../../ui";

export const PRIORITY_WORDS: Record<TaskPriority, { label: string; tone: StatusTone }> = {
  high: { label: "High", tone: "danger" },
  medium: { label: "Medium", tone: "warn" },
  low: { label: "Low", tone: "neutral" },
};

export const STATUS_WORDS: Record<TaskStatus, { label: string; tone: StatusTone }> = {
  todo: { label: "To do", tone: "neutral" },
  doing: { label: "In progress", tone: "info" },
  done: { label: "Done", tone: "ok" },
};
