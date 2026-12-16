// The starter library (styles, skills, the default Claude instructions) bundled at build time
// by scripts/build-seed.mjs, and installing it one step at a time.
import { DEFAULT_CLAUDE_INSTRUCTIONS_KEY, getSetting, putSetting } from "../features/settings";
import { createSkill, skillSlugs } from "../features/skills";
import { createStyle, libraryStyleSlugs } from "../features/styles";
import type { Actor, Env } from "../platform/env";
import bundle from "./bundle.json";

interface SeedStyle {
  slug: string;
  name: string;
  summary: string;
  tokens: unknown;
  docs: unknown[];
  assets: unknown[];
  components: unknown[];
}
interface SeedSkill {
  slug: string;
  name: string;
  description: string;
  order: number;
  body: string;
}
interface SeedBundle {
  styles: SeedStyle[];
  skills: SeedSkill[];
  claudeInstructions: string;
}

const seed = bundle as unknown as SeedBundle;
const SYSTEM: Actor = { kind: "system", id: null, name: "Starter library" };

export const defaultClaudeInstructions = () => seed.claudeInstructions;

// Installs one missing item per call so a single request stays far below the
// platform's per-request query limit. The dashboard calls it until `done`.
export async function seedNext(env: Env): Promise<{ done: boolean; installed: string | null; remaining: number; total: number }> {
  const total = seed.styles.length + seed.skills.length;
  // Archived rows count as present: something a person removed stays removed.
  const [haveStyles, haveSkills] = await Promise.all([libraryStyleSlugs(env), skillSlugs(env)]);
  const missingStyles = seed.styles.filter((s) => !haveStyles.has(s.slug));
  const missingSkills = seed.skills.filter((s) => !haveSkills.has(s.slug));
  const remaining = missingStyles.length + missingSkills.length;

  if ((await getSetting(env, DEFAULT_CLAUDE_INSTRUCTIONS_KEY)) === null) {
    await putSetting(env, DEFAULT_CLAUDE_INSTRUCTIONS_KEY, seed.claudeInstructions, null);
  }

  if (missingStyles.length) {
    const s = missingStyles[0];
    await createStyle(
      env,
      {
        name: s.name,
        summary: s.summary,
        scope: "library",
        slug: s.slug,
        package: { tokens: s.tokens, docs: s.docs, assets: s.assets, components: s.components },
        note: "Starter library",
      },
      SYSTEM,
    );
    return { done: remaining === 1, installed: s.name, remaining: remaining - 1, total };
  }
  if (missingSkills.length) {
    const k = missingSkills[0];
    await createSkill(env, { name: k.name, description: k.description, body: k.body, slug: k.slug, sortOrder: k.order }, SYSTEM);
    return { done: remaining === 1, installed: k.name, remaining: remaining - 1, total };
  }
  return { done: true, installed: null, remaining: 0, total };
}
