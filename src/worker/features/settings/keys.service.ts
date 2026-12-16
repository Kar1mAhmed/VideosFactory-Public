// Named API keys for outside services. A person adds them on the Configuration
// page; a project picks one per service (settings.voiceKeyId for the voice) or
// uses the service's default. The dashboard never sends a key's value to the
// browser, only its last four characters. Claude reads the value over MCP,
// because it calls the service itself.
import { listVoices } from "../../integrations/elevenlabs";
import { testDrive } from "../../integrations/gdrive";
import { testModal } from "../../integrations/modal";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { type KeyRow, archiveKeyRow, findKeyRow, insertKey, listKeyRows, listKeyRowsOf, makeDefaultKey, updateKeyRow } from "./keys.repo";
import { PROVIDERS, type Provider, chosenKeyId, cleanValue, envFallbackOf, isProvider, withArticle } from "./keys.rules";

export type { KeyRow } from "./keys.repo";

const rows = (env: Env, provider?: Provider): Promise<KeyRow[]> => (provider ? listKeyRowsOf(env.DB, provider) : listKeyRows(env.DB));

async function getKeyRow(env: Env, id: string): Promise<KeyRow> {
  const row = await findKeyRow(env.DB, text(id, 60));
  if (!row) throw fail(404, `No API key with the id "${text(id, 60)}".`);
  return row;
}

/** A project as the key list needs it: its name and its stored settings, which name its chosen key. */
interface ProjectKeyChoice {
  id: string;
  name: string;
  settings_json: string;
}

/** A live key with the projects that use it (chosen, or by default). */
export interface KeyWithProjects {
  row: KeyRow;
  projects: { id: string; name: string }[];
}

/** The live keys (of one service, or all), each with the projects in `projects` that use it. */
export async function listKeys(env: Env, input: { projects: ProjectKeyChoice[]; provider?: Provider }): Promise<KeyWithProjects[]> {
  const list = await rows(env, input.provider);
  const used = input.projects.map((p) => ({ id: p.id, name: p.name, keyId: chosenKeyId(p.settings_json) }));
  const ids = new Set(list.map((k) => k.id));
  return list.map((k) => ({
    row: k,
    // A project with no choice, or with a key that is gone, uses the default.
    projects: used.filter((p) => p.keyId === k.id || (k.is_default && (!p.keyId || !ids.has(p.keyId)))).map(({ id, name }) => ({ id, name })),
  }));
}

export async function createKey(env: Env, input: Record<string, unknown>, actor: Actor): Promise<KeyRow> {
  if (!isProvider(input.provider)) throw fail(400, `Pick a service: ${Object.keys(PROVIDERS).join(", ")}.`);
  const name = text(input.name, 80);
  if (!name) throw fail(400, "Give the key a name people will recognise, e.g. the account it belongs to.");
  const value = cleanValue(input.value, input.provider);
  const existing = await rows(env, input.provider);
  if (existing.some((k) => k.name.toLowerCase() === name.toLowerCase()))
    throw fail(409, `There is already ${withArticle(PROVIDERS[input.provider].label)} key called "${name}".`);
  const id = newId("key");
  const isDefault = !existing.length || input.isDefault === true;
  await insertKey(env.DB, { id, provider: input.provider, name, value, isDefault, notes: text(input.notes, 300), createdByName: actor.name, at: now() });
  const key = await getKeyRow(env, id);
  await logActivity(env, actor, {
    action: "created",
    entityType: "settings",
    entityId: key.id,
    summary: `Added the ${PROVIDERS[key.provider]?.label ?? key.provider} key ${key.name}`,
  });
  return key;
}

export async function updateKey(env: Env, input: { id: string; changes: Record<string, unknown> }, actor: Actor): Promise<KeyRow> {
  const row = await getKeyRow(env, input.id);
  const changes = input.changes;
  const name = changes.name !== undefined ? text(changes.name, 80) : row.name;
  if (!name) throw fail(400, "A key needs a name.");
  const value = changes.value !== undefined && changes.value !== "" ? cleanValue(changes.value, row.provider) : row.value;
  await updateKeyRow(env.DB, {
    id: row.id,
    provider: row.provider,
    name,
    value,
    notes: changes.notes !== undefined ? text(changes.notes, 300) : row.notes,
    isDefault: changes.isDefault === true ? 1 : row.is_default,
    clearOthers: changes.isDefault === true,
    at: now(),
  });
  const key = await getKeyRow(env, row.id);
  await logActivity(env, actor, {
    action: "saved",
    entityType: "settings",
    entityId: key.id,
    summary: `${changes.value ? "Replaced" : "Edited"} the ${PROVIDERS[key.provider]?.label ?? key.provider} key ${key.name}${changes.isDefault === true ? " and made it the default" : ""}`,
  });
  return key;
}

/** Remove a key. If it was the default, the oldest remaining key of the service becomes the default. */
export async function archiveKey(env: Env, id: string, actor: Actor): Promise<void> {
  const row = await getKeyRow(env, id);
  await archiveKeyRow(env.DB, row.id, now());
  if (row.is_default) {
    const next = (await rows(env, row.provider))[0];
    if (next) await makeDefaultKey(env.DB, next.id);
  }
  await logActivity(env, actor, {
    action: "archived",
    entityType: "settings",
    entityId: row.id,
    summary: `Removed the ${PROVIDERS[row.provider]?.label ?? row.provider} key ${row.name}`,
  });
}

/** A cheap call to the key's service (the Test button on the Configuration page); the message says what the service answered. */
export async function testKey(env: Env, id: string): Promise<string> {
  const row = await getKeyRow(env, id);
  if (row.provider === "gdrive") return testDrive(row.value);
  if (row.provider === "modal") return testModal(row.value);
  const key = await resolveKey(env, "elevenlabs", { keyId: id });
  if (!key) throw fail(404, "No such key.");
  // A cheap call that needs a valid key: the first page of the account's voices.
  const found = await listVoices(key.value, { source: "account" });
  return `The key works. The account has ${found.voices.length}${found.hasMore ? "+" : ""} voices.`;
}

export interface ResolvedKey {
  id: string;
  name: string;
  value: string;
  provider: Provider;
  /** How it was chosen, in words a person understands. */
  why: string;
}

/**
 * The key to use: the one asked for, else the project's choice, else the
 * service's default, else the Worker secret (kept as a last fallback so nothing
 * breaks before anyone adds a key). Null when there is none at all.
 */
export async function resolveKey(env: Env, provider: Provider, opts: { keyId?: string; projectSettingsJson?: string } = {}): Promise<ResolvedKey | null> {
  const list = await rows(env, provider);
  const pick = (k: KeyRow, why: string): ResolvedKey => ({ id: k.id, name: k.name, value: k.value, provider, why });
  const asked = opts.keyId;
  if (asked) {
    const k = list.find((x) => x.id === asked || x.name.toLowerCase() === asked.toLowerCase());
    if (!k) throw fail(404, `No ${PROVIDERS[provider].label} key "${asked}". Keys: ${list.map((x) => x.name).join(", ") || "none yet"}.`);
    return pick(k, "asked for by name");
  }
  const chosen = chosenKeyId(opts.projectSettingsJson);
  const own = chosen ? list.find((x) => x.id === chosen) : undefined;
  if (own) return pick(own, "chosen for this project");
  const def = list.find((x) => x.is_default) ?? list[0];
  if (def) return pick(def, chosen ? "the project's key was removed, so the default is used" : "the default key");
  const secret = envFallbackOf(env, provider);
  if (secret) return { id: "server", name: "Server secret", value: secret, provider, why: "no key added yet, so the server secret is used" };
  return null;
}

/** Every live key of a service, values included. Server use only (Modal accounts, Drive). */
export async function keysOf(env: Env, provider: Provider): Promise<{ id: string; name: string; value: string }[]> {
  return (await rows(env, provider)).map((k) => ({ id: k.id, name: k.name, value: k.value }));
}

/** The Google Drive key's value (the first live one), or a 503 asking an admin to add it. */
export async function driveCredential(env: Env): Promise<string> {
  const [key] = await keysOf(env, "gdrive");
  if (!key) throw fail(503, "Google Drive is not connected. An admin adds the Google Drive key on Settings, Configuration.");
  return key.value;
}
