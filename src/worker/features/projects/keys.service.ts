// The API keys as projects use them: which projects use each key (the Configuration page and
// list_api_keys), and handing a project's key to a Claude session. Composed here because
// projects build on settings: settings knows nothing about projects.
import type { Actor, Env } from "../../platform/env";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import type { KeyCreditView } from "../../../../shared/contracts/settings";
import {
  type KeyWithProjects,
  PROVIDERS,
  type Provider,
  type ResolvedKey,
  claudeProviderOf,
  covers,
  creditView,
  latestChecks,
  listKeys,
  refreshAllCredits,
  refreshKeyCredit,
  resolveKey,
  suggestKey,
} from "../settings";
import { listProjectKeyChoices } from "./projects.repo";
import { findProject } from "./projects.service";

/** The live keys (of one service, or all), each with the projects that use it. */
export async function listKeysWithProjects(env: Env, provider?: Provider): Promise<KeyWithProjects[]> {
  return listKeys(env, { projects: await listProjectKeyChoices(env.DB), provider });
}

/**
 * The key a Claude session asked for (by name, else the project's, else the default), logged in
 * the activity feed because it hands a secret out. `key` is null when the service has none.
 */
export async function readApiKey(
  env: Env,
  input: { project: unknown; provider: unknown; key: unknown },
  actor: Actor,
): Promise<{ provider: Provider; project: { id: string; name: string } | null; key: ResolvedKey | null }> {
  const provider = claudeProviderOf(input.provider);
  const project = input.project ? await findProject(env, input.project) : null;
  const key = await resolveKey(env, provider, { keyId: text(input.key, 80) || undefined, projectSettingsJson: project?.settings_json });
  if (key) {
    await logActivity(env, actor, {
      action: "note",
      entityType: "settings",
      entityId: key.id,
      projectId: project?.id ?? null,
      summary: `Read the ${PROVIDERS[provider].label} key ${key.name}${project ? ` for ${project.name}` : ""}`,
    });
  }
  return { provider, project, key };
}

/** An ElevenLabs key with its projects and credit, for check_key_credits and get_api_key. */
export interface KeyCredit {
  id: string;
  name: string;
  isDefault: boolean;
  projects: { id: string; name: string }[];
  credit: KeyCreditView;
}

/** Every ElevenLabs key with its credit; `refresh` asks ElevenLabs again first (one call per key). */
export async function elevenLabsCredits(env: Env, opts: { refresh: boolean }): Promise<KeyCredit[]> {
  if (opts.refresh) await refreshAllCredits(env, "session");
  const [keys, checks] = await Promise.all([listKeysWithProjects(env, "elevenlabs"), latestChecks(env)]);
  const at = new Date();
  return keys.map((k) => ({
    id: k.row.id,
    name: k.row.name,
    isDefault: Boolean(k.row.is_default),
    projects: k.projects,
    credit: creditView(checks.get(k.row.id) ?? null, k.row, at),
  }));
}

/**
 * The credit of the key a session was just given (checked live), and a key to use instead when it
 * cannot cover `need` credits. Null for the server secret, which is not tracked.
 */
export async function creditForKey(env: Env, keyId: string, need: number): Promise<{ credit: KeyCreditView; instead: KeyCredit | null } | null> {
  if (keyId === "server") return null;
  await refreshKeyCredit(env, keyId, "session").catch(() => null);
  const all = await elevenLabsCredits(env, { refresh: false });
  const mine = all.find((k) => k.id === keyId);
  if (!mine) return null;
  return { credit: mine.credit, instead: covers(mine.credit, need) ? null : suggestKey(all, need, keyId) };
}
