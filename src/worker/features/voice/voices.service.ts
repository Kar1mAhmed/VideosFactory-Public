// Finding ElevenLabs voices so a person can pick a project's voice by listening: which key a
// search uses, and the search and lookup themselves (integrations/elevenlabs.ts).
import { type Voice, getVoice, listVoices } from "../../integrations/elevenlabs";
import type { Env } from "../../platform/env";
import { findProject, getProjectRow } from "../projects";
import { resolveKey } from "../settings";

interface VoiceSearch {
  source: "account" | "library";
  search: string;
  language: string;
  gender: string;
  /** The library's page number, or the account's next-page token, as the last result gave it. */
  page: string;
}

type Key = NonNullable<Awaited<ReturnType<typeof resolveKey>>>;

// The ElevenLabs key for a voice call: `keyId` picks one, `projectId` uses that project's
// choice, otherwise the default key. Null when no key has been added.
export async function voiceKey(env: Env, o: { projectId?: string; keyId?: string }): Promise<Key | null> {
  const project = o.projectId ? await getProjectRow(env, o.projectId) : null;
  return resolveKey(env, "elevenlabs", { keyId: o.keyId || undefined, projectSettingsJson: project?.settings_json });
}

/** The key search_voices uses: the named project's (by id, slug or name), else the default. */
export async function voiceKeyOfProject(env: Env, projectRef: unknown): Promise<Key | null> {
  const project = projectRef ? await findProject(env, projectRef) : null;
  return resolveKey(env, "elevenlabs", { projectSettingsJson: project?.settings_json });
}

export function searchVoices(key: Key, o: VoiceSearch): Promise<{ voices: Voice[]; hasMore: boolean; nextPage: string | null }> {
  return listVoices(key.value, {
    source: o.source,
    search: o.search,
    language: o.language,
    gender: o.gender,
    page: o.source === "library" ? Number(o.page) || 0 : undefined,
    pageToken: o.source === "account" ? o.page || undefined : undefined,
  });
}

export const lookUpVoice = (key: Key, id: string): Promise<Voice> => getVoice(key.value, id);
