// How a project reads: its status (word, dot colour, place when sorting) and its language.
import { PROJECT_COLORS, PROJECT_STATUSES, type ProjectColor, type ProjectStatus } from "../../../../shared/contracts/projects";
import type { StatusTone } from "../../ui";

export const STATUS_LABEL: Record<ProjectStatus, string> = { draft: "Draft", active: "Active", paused: "Paused" };
export const STATUS_TONE: Record<ProjectStatus, StatusTone> = { draft: "neutral", active: "ok", paused: "warn" };
export const STATUS_HINT: Record<ProjectStatus, string> = {
  draft: "Being set up. Not produced on a schedule.",
  active: "Produced on a schedule.",
  paused: "Kept, but nothing new is produced.",
};
export const STATUS_ORDER: Record<ProjectStatus, number> = { active: 0, draft: 1, paused: 2 };

/** The statuses in the order they are offered. */
export const STATUS_CHOICES: ProjectStatus[] = ["active", "draft", "paused"];

export const isProjectStatus = (value: string): value is ProjectStatus => (PROJECT_STATUSES as readonly string[]).includes(value);
/** ProjectView.color is typed as a string on the wire; this narrows it to a tile colour. */
export const isProjectColor = (value: string): value is ProjectColor => (PROJECT_COLORS as readonly string[]).includes(value);

/** The languages a project can be made in, with the labels people see. */
export const LANGUAGES = [
  { value: "en", label: "English" },
  { value: "de", label: "German" },
  { value: "ar-EG", label: "Egyptian Arabic" },
  { value: "ar", label: "Arabic (standard)" },
];

export const languageLabel = (code: string) => LANGUAGES.find((l) => l.value === code)?.label ?? code;
