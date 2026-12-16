// Credit tracking of ElevenLabs keys and Modal accounts. The server asks ElevenLabs for each key's account credits,
// and each Modal account's voice app for the account's usage this month (every 6 hours from the cron, on Refresh,
// and when a session reads a key) and keeps each answer
// as a check; the newest check is the key's state. A Claude session that runs into a problem
// (out of credits, blocked, refused) reports it, and the key is flagged until a person clears it
// or a check shows the credits came back (credits.rules.ts flagClears).
import { KEY_FLAGS, type KeyCreditView, type KeyFlag } from "../../../../shared/contracts/settings";
import { getSubscription } from "../../integrations/elevenlabs";
import { modalUsage, parseModalKey } from "../../integrations/modal";
import type { Actor, Env } from "../../platform/env";
import { fail } from "../../platform/errors";
import { newId } from "../../platform/ids";
import { now } from "../../platform/time";
import { text } from "../../platform/validate";
import { logActivity } from "../activity";
import { type CreditCheckRow, clearKeyFlag, insertCreditCheck, latestCreditChecks, pruneCreditChecks, setKeyFlag } from "./credits.repo";
import { type CreditCheck, FLAG_LABELS, HISTORY_DAYS, TRACKED, creditView, flagClears, tracksCredit } from "./credits.rules";
import { type KeyRow, findKeyRow, listKeyRowsOf } from "./keys.repo";
import { type CreditReading, modalReading } from "./usage.rules";

export type CreditSource = "schedule" | "person" | "session";

/** Asks the service of a key how much of its credit is used. A Modal key that cannot even be parsed is reported as a failed check. */
async function readCredit(row: KeyRow): Promise<CreditReading | { error: string }> {
  if (row.provider === "modal") {
    try {
      return modalReading(await modalUsage(parseModalKey(row.name, row.value)), new Date());
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }
  return getSubscription(row.value);
}

async function liveKey(env: Env, id: string): Promise<KeyRow> {
  const row = await findKeyRow(env.DB, text(id, 60));
  if (!row) throw fail(404, `No API key with the id "${text(id, 60)}".`);
  return row;
}

const SYSTEM: Actor = { kind: "system", id: null, name: "Credit check" };

/** Asks ElevenLabs for the key's credit, stores the answer, and clears a flag the answer shows is gone. */
async function checkRow(env: Env, row: KeyRow, source: CreditSource): Promise<CreditCheck> {
  const at = now();
  const sub = await readCredit(row);
  const check: CreditCheck =
    "error" in sub
      ? { checked_at: at, ok: 0, plan: "", used: null, quota: null, resets_at: null, renews_at: null, error: sub.error }
      : { checked_at: at, ok: 1, plan: sub.plan, used: sub.used, quota: sub.quota, resets_at: sub.resetsAt, renews_at: sub.renewsAt, error: "" };
  await insertCreditCheck(env.DB, {
    id: newId("kcc"),
    keyId: row.id,
    at,
    source,
    ok: Boolean(check.ok),
    plan: check.plan,
    status: "error" in sub ? "" : sub.status,
    used: check.used,
    quota: check.quota,
    resetsAt: check.resets_at,
    renewsAt: check.renews_at,
    error: check.error,
  });
  if (flagClears(row, check)) {
    await clearKeyFlag(env.DB, row.id);
    await logActivity(env, SYSTEM, {
      action: "note",
      entityType: "settings",
      entityId: row.id,
      summary: `Cleared "${FLAG_LABELS[row.flag as KeyFlag] ?? row.flag}" on the ElevenLabs key ${row.name}: its credits came back`,
    });
  }
  return check;
}

/** Checks one key now. Returns the key as it is after the check (a flag may have cleared). */
export async function refreshKeyCredit(env: Env, id: string, source: CreditSource): Promise<KeyRow> {
  const row = await liveKey(env, id);
  if (!tracksCredit(row)) throw fail(400, "Only ElevenLabs and Modal keys report their credits.");
  await checkRow(env, row, source);
  return liveKey(env, row.id);
}

/** Checks every ElevenLabs key and Modal account (the cron and Refresh all), in parallel, and drops history past 90 days. */
export async function refreshAllCredits(env: Env, source: CreditSource): Promise<{ checked: number; failed: number }> {
  const keys = (await Promise.all(TRACKED.map((p) => listKeyRowsOf(env.DB, p)))).flat();
  const checks = await Promise.all(keys.map((row) => checkRow(env, row, source)));
  const failed = checks.filter((c) => !c.ok).length;
  await pruneCreditChecks(env.DB, new Date(Date.now() - HISTORY_DAYS * 86_400_000).toISOString());
  return { checked: keys.length, failed };
}

/** Every Modal account with its credit this month; `refresh` asks every account again first. */
export async function modalCredits(env: Env, opts: { refresh: boolean }): Promise<{ id: string; name: string; credit: KeyCreditView }[]> {
  if (opts.refresh) await Promise.all((await listKeyRowsOf(env.DB, "modal")).map((row) => checkRow(env, row, "session")));
  const [rows, checks] = await Promise.all([listKeyRowsOf(env.DB, "modal"), latestChecks(env)]);
  const at = new Date();
  return rows.map((r) => ({ id: r.id, name: r.name, credit: creditView(checks.get(r.id) ?? null, r, at, "usd") }));
}

/** The newest check of every key, by key id. */
export async function latestChecks(env: Env): Promise<Map<string, CreditCheckRow>> {
  return new Map((await latestCreditChecks(env.DB)).map((c) => [c.key_id, c]));
}

/**
 * Flags a key with a problem a session or person ran into. The key is checked first, so the flag
 * records what was left; a check that already shows plenty left does not stop the flag (a session
 * may have seen a block the numbers cannot show).
 */
export async function flagKey(env: Env, input: { id: string; problem: unknown; note: unknown; projectId?: string | null }, actor: Actor): Promise<KeyRow> {
  const row = await liveKey(env, input.id);
  if (row.provider !== "elevenlabs") throw fail(400, "Only ElevenLabs keys can be flagged. A Modal account shows its own usage on the Configuration page.");
  const problem: KeyFlag = KEY_FLAGS.find((f) => f === input.problem) ?? "other";
  const note = text(input.note, 300);
  const check = row.provider === "elevenlabs" ? await checkRow(env, row, actor.kind === "claude" ? "session" : "person") : null;
  const left = check?.ok && check.quota != null && check.used != null ? Math.max(0, check.quota - check.used) : null;
  await setKeyFlag(env.DB, { id: row.id, flag: problem, note, byName: actor.name, left, at: now() });
  await logActivity(env, actor, {
    action: "note",
    entityType: "settings",
    entityId: row.id,
    projectId: input.projectId ?? null,
    summary: `Flagged the ElevenLabs key ${row.name}: ${FLAG_LABELS[problem]}${note ? ` (${note})` : ""}`,
  });
  return liveKey(env, row.id);
}

export async function clearFlag(env: Env, id: string, actor: Actor): Promise<KeyRow> {
  const row = await liveKey(env, id);
  if (!row.flag) return row;
  await clearKeyFlag(env.DB, row.id);
  await logActivity(env, actor, {
    action: "note",
    entityType: "settings",
    entityId: row.id,
    summary: `Cleared "${FLAG_LABELS[row.flag as KeyFlag] ?? row.flag}" on the ElevenLabs key ${row.name}`,
  });
  return liveKey(env, row.id);
}
