// Skill rows as the API sends them (types in shared/contracts/skills.ts).
import type { SkillListItem, SkillView } from "../../../../shared/contracts/skills";
import { wordCount } from "../../platform/format";
import type { SkillWithBodyRow } from "./skills.repo";
import type { LoadedSkill } from "./skills.types";

export function skillListItem(r: SkillWithBodyRow, withBody = false): SkillListItem {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    isEnabled: r.is_enabled === 1,
    sortOrder: r.sort_order,
    version: r.current_version,
    updatedAt: r.updated_at,
    words: wordCount(r.body),
    ...(withBody ? { body: r.body } : {}),
  };
}

export function skillView({ skill, version, body, versions }: LoadedSkill): SkillView {
  return {
    id: skill.id,
    slug: skill.slug,
    name: skill.name,
    description: skill.description,
    isEnabled: skill.is_enabled === 1,
    sortOrder: skill.sort_order,
    currentVersion: skill.current_version,
    version,
    body,
    versions,
  };
}
