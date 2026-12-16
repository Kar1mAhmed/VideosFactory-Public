// Types of the skills feature shared by its service, view and tools.
import type { SkillVersionEntry } from "../../../../shared/contracts/skills";
import type { SkillRow } from "./skills.repo";

/** One version of a skill as read: the skill, the version asked for, its text and every version. */
export interface LoadedSkill {
  skill: SkillRow;
  version: number;
  body: string;
  versions: SkillVersionEntry[];
}
