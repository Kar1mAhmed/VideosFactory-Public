// The skills feature's calls: the global skills every project follows, their versions, on and off.
import type { OkResponse } from "../../../../shared/contracts/common";
import type { SkillCreateInput, SkillListResponse, SkillResponse, SkillSaveInput } from "../../../../shared/contracts/skills";
import { request } from "../../lib/http";

export const SKILLS_KEY = "/skills";
export const skillKey = (id: string) => `/skills/${id}`;

export const listSkills = () => request<SkillListResponse>("GET", SKILLS_KEY);
/** One skill; with `version`, its text at that version. */
export const getSkill = (id: string, version?: number) => request<SkillResponse>("GET", version ? `${skillKey(id)}?version=${version}` : skillKey(id));
export const createSkill = (input: SkillCreateInput) => request<SkillResponse>("POST", SKILLS_KEY, input);
export const saveSkill = (id: string, input: SkillSaveInput) => request<SkillResponse>("PUT", skillKey(id), input);
export const removeSkill = (id: string) => request<OkResponse>("DELETE", skillKey(id));
