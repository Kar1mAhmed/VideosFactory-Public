// Switching a skill on or off: the switch moves at once, in the list and on the skill's page, and
// moves back with a toast if the server refuses. Used by the list row and the skill's page.
import type { SkillListItem, SkillListResponse, SkillResponse } from "../../../../shared/contracts/skills";
import { useAction } from "../../lib/hooks";
import { getQueryData, optimisticUpdate, setQueryData } from "../../lib/query";
import { SKILLS_KEY, saveSkill, skillKey } from "./api";

export function useSkillSwitch(skill: Pick<SkillListItem, "id" | "name">) {
  return useAction(
    async (on: boolean) => {
      const detailKey = skillKey(skill.id);
      const detail = getQueryData<SkillResponse>(detailKey);
      // Each undo puts back only this skill's switch, so another skill switched meanwhile keeps its state.
      const switchTo = (value: boolean) => (s: SkillListItem) => (s.id === skill.id ? { ...s, isEnabled: value } : s);
      if (detail) setQueryData<SkillResponse>(detailKey, (old) => ({ skill: { ...(old ?? detail).skill, isEnabled: on } }));
      try {
        const save = () => saveSkill(skill.id, { isEnabled: on });
        // The list is changed only when it is cached: an empty stand-in would flash "No skills yet".
        const reply = getQueryData<SkillListResponse>(SKILLS_KEY)
          ? await optimisticUpdate<SkillListResponse, SkillResponse>(
              SKILLS_KEY,
              (old) => ({ skills: (old?.skills ?? []).map(switchTo(on)) }),
              save,
              (cur) => ({ skills: (cur?.skills ?? []).map(switchTo(!on)) }),
            )
          : await save();
        if (detail) setQueryData<SkillResponse>(detailKey, reply);
      } catch (error) {
        if (detail) setQueryData<SkillResponse>(detailKey, (old) => ({ skill: { ...(old ?? detail).skill, isEnabled: !on } }));
        throw error;
      }
      return on;
    },
    { success: (on) => (on ? `${skill.name} switched on` : `${skill.name} switched off`) },
  );
}
