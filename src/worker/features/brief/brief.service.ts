// The production brief: everything a session needs to make a video for one project, in one
// document (settings, instructions, style contract, libraries, skills), plus which source wins.
// This file gathers it from the features that own each part; brief.markdown.ts writes it out.
import type { Platform } from "../../../../shared/domain/platforms";
import type { Env } from "../../platform/env";
import { performanceSection } from "../analytics";
import { componentCatalogue } from "../components";
import { imageLibrarySection } from "../images";
import { type ProjectRow, type ProjectSettings, elevenLabsCredits, getProjectRow, projectOverrides, settingsOf } from "../projects";
import { projectPlatforms } from "../publishing";
import { type ResolvedKey, creditLine, resolveKey } from "../settings";
import { type SkillWithBodyRow, listSkills } from "../skills";
import { soundLibrarySection } from "../sounds";
import { type LoadedStyle, loadStyle } from "../styles";

/** What a brief is written from. The library sections come already written by their features. */
export interface BriefData {
  project: ProjectRow;
  settings: ProjectSettings;
  key: ResolvedKey | null;
  /** The key's credit at its last check, as one line; "" when never checked. */
  keyCredit: string;
  overrides: string[];
  style: LoadedStyle | null;
  platforms: Platform[];
  performance: string;
  components: string;
  sounds: string;
  images: string;
  /** Null when the session left the skills out. */
  skills: SkillWithBodyRow[] | null;
}

/** Everything a brief of one project is written from (briefMarkdown writes it). */
export async function loadBrief(env: Env, projectIdOrSlug: string, includeSkills = true): Promise<BriefData> {
  const project = await getProjectRow(env, projectIdOrSlug);
  const key = await resolveKey(env, "elevenlabs", { projectSettingsJson: project.settings_json }).catch(() => null);
  const overrides = await projectOverrides(env, project);
  const credit = key ? (await elevenLabsCredits(env, { refresh: false }).catch(() => [])).find((k) => k.id === key.id)?.credit : undefined;
  const style = project.style_id ? await loadStyle(env, project.style_id) : null;
  return {
    project,
    settings: settingsOf(project),
    key,
    keyCredit: credit?.checkedAt ? creditLine(credit) : "",
    overrides,
    style,
    platforms: await projectPlatforms(env, project.id),
    // Stage 4: how this project's posted videos did, so the next ones learn from them.
    performance: await performanceSection(env, project.id),
    components: await componentCatalogue(env, project.id),
    sounds: await soundLibrarySection(env),
    images: await imageLibrarySection(env),
    skills: includeSkills ? await listSkills(env, { enabledOnly: true }) : null,
  };
}
