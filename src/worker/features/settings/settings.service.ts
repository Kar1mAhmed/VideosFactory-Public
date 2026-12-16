// Workspace settings kept in the settings table, and the instructions every Claude session
// reads first (the starter text until a person edits it on the Claude page).
import type { Env } from "../../platform/env";
import { now } from "../../platform/time";
import { deleteSetting, findSetting, findSettingWithAuthor, upsertSetting } from "./settings.repo";

export const DEFAULT_CLAUDE_INSTRUCTIONS_KEY = "claude_instructions";

export async function getSetting(env: Env, key: string): Promise<string | null> {
  return (await findSetting(env.DB, key))?.value ?? null;
}

// The instructions every session reads first. The copy stored at install is
// only a snapshot of the starter text: until a person edits it in the dashboard
// (updated_by is set), the current starter text is used, so updates to it reach
// every workspace with the next deploy.
export async function claudeInstructions(env: Env, fallback: string): Promise<string> {
  const row = await findSettingWithAuthor(env.DB, DEFAULT_CLAUDE_INSTRUCTIONS_KEY);
  return row && row.updated_by ? row.value : fallback;
}

export async function putSetting(env: Env, key: string, value: string, userId: string | null): Promise<void> {
  await upsertSetting(env.DB, { key, value, updatedBy: userId, at: now() });
}

export async function removeSetting(env: Env, key: string): Promise<void> {
  await deleteSetting(env.DB, key);
}
